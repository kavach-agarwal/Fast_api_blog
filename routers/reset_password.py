import hashlib
import secrets

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

import models
from auth import hash_password
from database import get_db                     # apne project ke hisaab se
from email_utils import send_password_reset_email
from redis_client import redis_client

router = APIRouter()

RESET_TTL_SECONDS = 900  # 15 min
INVALID_MSG = "This reset link is invalid or has expired. Please click 'Forgot password' again to get a new one."

# Lua script: GET + compare + DEL, ek atomic step mein
VERIFY_AND_DELETE = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
    redis.call('DEL', KEYS[1])
    return 1
end
return 0
"""

verify_script = redis_client.register_script(VERIFY_AND_DELETE)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    token: str
    new_password: str


@router.post("/forgot-password")
async def forgot_password(
    data: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    email = data.email.lower()

    result = await db.execute(
        select(models.User).where(func.lower(models.User.email) == email)
    )
    user = result.scalars().first()

    if user:
        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(token.encode()).hexdigest()

        # normal SET: purana token overwrite hota hai, toh latest hi valid rahega
        await redis_client.set(f"reset:{email}", token_hash, ex=RESET_TTL_SECONDS)

        background_tasks.add_task(
            send_password_reset_email, user.email, user.username, email, token
        )

    # user mile ya na mile, response same
    return {"message": "If that email exists, a reset link has been sent."}


@router.post("/reset-password")
async def reset_password(
    data: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    email = data.email.lower()
    redis_key = f"reset:{email}"
    incoming_hash = hashlib.sha256(data.token.encode()).hexdigest()

    # 1. user ko row lock ke saath select karo
    result = await db.execute(
        select(models.User)
        .where(func.lower(models.User.email) == email)
        .with_for_update()
    )
    user = result.scalars().first()

    if not user:
        raise HTTPException(status_code=400, detail=INVALID_MSG)

    # 2. token verify + delete (atomic, Lua)
    ok = await verify_script(keys=[redis_key], args=[incoming_hash])

    if ok != 1:
        raise HTTPException(status_code=400, detail=INVALID_MSG)

    # 3. password update + commit; fail ho toh token wapas
    try:
        user.password_hash = hash_password(data.new_password)  # column ka naam apne model se match karo
        await db.commit()
    except Exception:
        await db.rollback()
        # best effort: token wapas daalo taaki user wahi link dobara try kar sake
        try:
            await redis_client.set(redis_key, incoming_hash, ex=RESET_TTL_SECONDS)
        except Exception:
            pass  # Redis bhi down hai toh user ko dobara forgot-password karna padega
        raise HTTPException(status_code=500, detail="Could not reset password. Please try again.")

    return {"message": "Password reset successful."}