from typing import Annotated
from sqs_utils import notify_followers
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from fastapi import APIRouter, Depends, HTTPException, Query, status
import models
from database import get_db
from schemas import PostCreate, PostResponse, PostUpdate,PaginatedPostsResponse,CursorParams
from auth import CurrentUser
router = APIRouter()
from datetime import datetime, date, time, timedelta
from sqlalchemy import and_, or_

@router.get("", response_model=PaginatedPostsResponse)
async def get_posts(
    db: Annotated[AsyncSession, Depends(get_db)],
    id: Annotated[int | None, Query()] = None,
    date_posted: Annotated[datetime | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 10
):
    # Create Pydantic cursor object
    cursor = CursorParams(
        id=id,
        date_posted=date_posted
    )

    print("CURSOR OBJECT:", cursor)
    print("CURSOR ID:", cursor.id)
    print("CURSOR DATE:", cursor.date_posted)

    stmt = (
        select(models.Post)
        .options(selectinload(models.Post.author))
    )

    # Apply cursor filter
    if cursor.id is not None and cursor.date_posted is not None:
        stmt = stmt.where(
            or_(
                models.Post.date_posted < cursor.date_posted,
                and_(
                    models.Post.date_posted == cursor.date_posted,
                    models.Post.id < cursor.id
                )
            )
        )

    stmt = (
        stmt
        .order_by(
            models.Post.date_posted.desc(),
            models.Post.id.desc()
        )
        .limit(limit + 1)
    )

    result = await db.execute(stmt)
    posts = result.scalars().all()

    has_more = len(posts) > limit

    return {
        "posts": posts[:limit],
        "next_cursor": (
            {
                "id": posts[limit - 1].id,
                "date_posted": posts[limit - 1].date_posted
            } if has_more else None
        ),
        "has_more": has_more,
        "limit": limit
    }


@router.post("", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
async def create_post(
    post: PostCreate,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    new_post = models.Post(
        title=post.title,
        content=post.content,
        user_id=current_user.id,
    )
    db.add(new_post)
    await db.commit()
    await db.refresh(new_post)               # saare columns
    await db.refresh(new_post, ["author"])   # author relationship
    post_id = new_post.id

    try:
        await notify_followers(db, new_post, current_user)
    except Exception:
        # post commit ho chuki hai, sirf session saaf karo
        await db.rollback()
        result = await db.execute(
            select(models.Post)
            .options(selectinload(models.Post.author))
            .where(models.Post.id == post_id),
        )
        new_post = result.scalars().one()

    return new_post

@router.get("/{post_id}", response_model=PostResponse)
async def get_post(post_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    
    result = await db.execute(
        select(models.Post)
        .options(selectinload(models.Post.author))
        .where(models.Post.id == post_id),
    )
    post = result.scalars().first()
    if post:
        return post
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")


@router.put("/{post_id}", response_model=PostResponse)
async def update_post_full(
    post_id: int,
    post_data: PostCreate,
    current_user :CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(models.Post).where(models.Post.id == post_id))
    post = result.scalars().first()
    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )
    if post.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail ="Not authority to update the post"
        )

    post.title = post_data.title
    post.content = post_data.content

    await db.commit()
    await db.refresh(post, attribute_names=["author"])
    return post


@router.patch("/{post_id}", response_model=PostResponse)
async def update_post_partial(
    post_id: int,
    post_data: PostUpdate,
    current_user :CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(models.Post).where(models.Post.id == post_id))
    post = result.scalars().first()
    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )
    if post.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authority to update the post"
            )

    update_data = post_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(post, field, value)

    await db.commit()
    await db.refresh(post, attribute_names=["author"])
    return post


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(post_id: int,current_user :CurrentUser, db: Annotated[AsyncSession, Depends(get_db)]):
    result = await db.execute(select(models.Post).where(models.Post.id == post_id))
    post = result.scalars().first()
    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )
    if post.user_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail ="Not authority to update the post"
                )
    await db.delete(post)
    await db.commit()