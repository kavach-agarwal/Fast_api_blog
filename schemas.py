from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserBase(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    email: EmailStr = Field(max_length=120)


class UserCreate(UserBase):
    password: str = Field(min_length=8)


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    image_file: str | None
    image_path: str


class UserPrivate(UserPublic):
    email: EmailStr


class UserUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=1, max_length=50)
    email: EmailStr | None = Field(default=None, max_length=120)

class Token(BaseModel):
    access_token: str
    token_type: str


class PostBase(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    content: str = Field(min_length=1)


class PostCreate(PostBase):
    pass


class PostUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=100)
    content: str | None = Field(default=None, min_length=1)


class PostResponse(PostBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    date_posted: datetime
    author: UserPublic
class CursorResponse(BaseModel):
    id: int=Field(ge=1)
    date_posted: datetime
class PaginatedPostsResponse(BaseModel):
    posts: list[PostResponse]
    next_cursor: CursorResponse | None
    has_more: bool
    limit: int
from pydantic import BaseModel, model_validator
class CursorParams(BaseModel):

    id: int | None = None
    date_posted: datetime | None = None

    @model_validator(mode="after")
    def validate_cursor(self):
        if (self.id is None) != (self.date_posted is None):
            raise ValueError("Both required together")

        return self