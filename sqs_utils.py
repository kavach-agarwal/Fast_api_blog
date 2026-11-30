import json

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from starlette.concurrency import run_in_threadpool
from sqlalchemy import select
import models
from config import settings


# short timeouts: SQS atke to post ka response na ruke
_sqs = boto3.client(
    "sqs",
    region_name=settings.s3_region,
    aws_access_key_id=(
        settings.s3_access_key_id.get_secret_value()
        if settings.s3_access_key_id
        else None
    ),
    aws_secret_access_key=(
        settings.s3_secret_access_key.get_secret_value()
        if settings.s3_secret_access_key
        else None
    ),
    config=Config(
        connect_timeout=2,
        read_timeout=3,
        retries={"max_attempts": 1},
    ),
)
def _send(payload: dict) -> None:
    _sqs.send_message(
        QueueUrl=settings.sqs_queue_url,
        MessageBody=json.dumps(payload),
    )



async def notify_followers(db, post, author) -> None:
    if not settings.sqs_queue_url:
        return
    try:
        result = await db.execute(
            select(models.User.email)
            .join(models.Follow, models.Follow.follower_id == models.User.id)
            .where(models.Follow.followed_id == author.id),
        )
        emails = list(result.scalars().all())
        if not emails:
            return  # koi follower nahi, SQS call bhi nahi
        payload = {
            "post_id": post.id,
            "post_title": post.title,
            "author_username": author.username,
            "emails": emails,
        }
        await run_in_threadpool(_send, payload)
    except Exception:
        # email critical nahi hai, post fail mat karo
        pass