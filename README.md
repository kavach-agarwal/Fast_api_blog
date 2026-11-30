# FastAPI Blog

A multi-user blog built with FastAPI. Users can register, log in, write and edit posts, follow other authors, upload a profile picture and reset a forgotten password by email. It ships with a responsive web UI (light, dark and auto themes) and is deployed on AWS (EC2, S3, SQS, IAM) behind Nginx.

Repository: https://github.com/kavach-agarwal/Fast_api_blog

## Features

- Registration and login with JWT bearer tokens
- Passwords hashed with Argon2, never stored in plain text
- Create, read, update (full and partial) and delete posts, with owner-only permissions
- Cursor-based pagination for the home feed and for each author's posts (stable under inserts, no OFFSET scans)
- Follow and unfollow authors; race-safe (duplicate follows return 409)
- Followers are notified of new posts through Amazon SQS
- Profile pictures resized to 300x300 and stored in Amazon S3
- Password reset by email: single-use token, 15-minute expiry, stored only as a SHA-256 hash in Redis, verified and deleted atomically with a Lua script
- Web UI: server-rendered Jinja2 templates with vanilla JavaScript, infinite scroll, inline post editing, image preview before upload, light/dark/auto theme
- `/health` endpoint that checks the database connection
- Interactive API documentation at `/docs` (Swagger UI)
- Database schema managed with Alembic migrations

## Tech stack

| Part               | Tool                                    |
| ------------------ | --------------------------------------- |
| Web framework      | FastAPI, served by Uvicorn              |
| Database           | MySQL, async SQLAlchemy (aiomysql)      |
| Migrations         | Alembic                                 |
| Cache / tokens     | Redis (password-reset tokens)           |
| Queue              | Amazon SQS (follower notifications)     |
| File storage       | Amazon S3 (boto3)                       |
| Authentication     | JWT (PyJWT), Argon2 (pwdlib)            |
| Frontend           | Jinja2 templates, vanilla JS, plain CSS |
| Package management | uv                                      |
| Hosting            | AWS EC2 (Ubuntu 24.04), Nginx, systemd  |

## Architecture

Browser -> Nginx (port 80) -> Uvicorn / FastAPI (127.0.0.1:8000) -> MySQL, Redis, S3 and SQS.

- Nginx is the only public entry point. It serves `/static/` directly from disk and forwards everything else to the app.
- Uvicorn listens on localhost only, so it cannot be reached from the internet directly.
- systemd runs the app as a service, so it starts on boot and restarts if it crashes.
- On EC2 the app gets S3 and SQS permissions from an IAM role, so no AWS access keys are stored on the server.
- Page routes (`/`, `/login`, `/account`, ...) return HTML. Data comes from the JSON API under `/api/...`, which the page scripts call with `fetch`.

## API overview

| Area   | Endpoints                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------- |
| Auth   | `POST /api/users` (register), `POST /api/users/token` (login), `GET /api/users/me`                      |
| Users  | `GET/PATCH/DELETE /api/users/{id}`, `PATCH/DELETE /api/users/{id}/picture`, `GET /api/users/{id}/posts` |
| Follow | `POST /api/users/follow/{id}`, `DELETE /api/users/follow/{id}`                                          |
| Posts  | `GET/POST /api/posts`, `GET/PUT/PATCH/DELETE /api/posts/{id}`                                           |
| Reset  | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`                                       |

List endpoints take `limit` (1-50), `id` and `date_posted` (the cursor from the previous page's `next_cursor`) and return `posts`, `next_cursor`, `has_more` and `limit`.

## Project layout

```
main.py              app setup, page routes, error handlers
routers/             users.py, posts.py, reset_password.py
models.py            SQLAlchemy models (User, Post, Follow)
schemas.py           Pydantic schemas
auth.py              hashing, JWT, current-user dependencies
image_utils.py       profile-picture processing and S3 upload
sqs_utils.py         follower notifications
email_utils.py       password-reset email
redis_client.py      Redis connection
templates/           Jinja2 pages
static/css/          style.css
static/js/           common.js, auth.js, feed.js, post.js, profile.js, account.js
alembic/             migrations
```

## Run it locally

You need Python, MySQL, Redis and [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/kavach-agarwal/Fast_api_blog.git
cd Fast_api_blog
uv sync
```

Create a MySQL database, then create a `.env` file in the project root:

```
SECRET_KEY=<a long random string>
DATABASE_URL=mysql+aiomysql://<user>:<password>@localhost:3306/fast_api_blog
FRONTEND_URL=http://localhost:8000

MAIL_SERVER=<smtp host>
MAIL_PORT=<smtp port>
MAIL_USERNAME=<smtp username>
MAIL_PASSWORD=<smtp password>
MAIL_FROM=<sender address>
MAIL_USE_TLS=true

S3_BUCKET_NAME=<your bucket>
S3_REGION=ap-southeast-2
# Only needed on your own machine. Leave these out on EC2 and use an IAM role.
S3_ACCESS_KEY_ID=<access key>
S3_SECRET_ACCESS_KEY=<secret key>

# Redis and SQS settings: use the variable names defined in config.py
REDIS_URL=redis://localhost:6379/0
SQS_QUEUE_URL=<your queue url>
```

Never commit `.env` to Git. Use a long random `SECRET_KEY`, for example the output of `openssl rand -hex 32`. If your database password contains special characters such as `$`, write them URL-encoded in `DATABASE_URL` (`$` becomes `%24`).

The password-reset email link must look like `FRONTEND_URL/reset-password?token=<token>&email=<email>`, because the reset page needs both values.

Create the tables and start the app:

```bash
uv run alembic upgrade head
uv run uvicorn main:app --reload
```

Open http://127.0.0.1:8000 for the site and http://127.0.0.1:8000/docs for the API docs.

### Optional: load sample data

```bash
uv run python populate_db.py
```

Run it once on an empty database. Running it twice fails because the users already exist.

## Deploy on AWS EC2

1. Launch an Ubuntu 24.04 EC2 instance and allow ports 22 (SSH) and 80 (HTTP) in its Security Group.
2. Install the packages: `sudo apt install nginx mysql-server redis-server git python3-venv`, and install `uv`.
3. Create the MySQL database and a dedicated database user (do not use MySQL `root` for the app).
4. Clone the repo to `/var/www/fastapi-blog`, run `uv sync`, and create the `.env` file on the server.
5. Run `uv run alembic upgrade head`.
6. Create a systemd service that runs `.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000` and enable it.
7. Configure Nginx to serve `/static/` from the `static` folder and proxy everything else to `127.0.0.1:8000`.
8. Create an IAM role with a policy limited to your S3 bucket and SQS queue, and attach it to the instance. Remove the S3 key lines from the server's `.env`.
9. On a small instance (about 1 GB RAM), add a swap file so MySQL is not killed when memory runs low.

### Updating the server

```bash
cd /var/www/fastapi-blog
git pull
uv sync
uv run alembic upgrade head
sudo systemctl restart <your-service-name>
```

Do not edit files directly on the server, because it causes merge conflicts on the next `git pull`.

## Known limitations

- Single server: if the instance is down, the site is down.
- MySQL and Redis run on the same machine as the app. Managed services (Amazon RDS, ElastiCache) would be the next step.
- The site uses plain HTTP. HTTPS with a domain name is the first improvement planned.
- The public IP changes when the instance is stopped and started, unless an Elastic IP or domain is attached.
- The login token is kept in browser `localStorage`. An HttpOnly cookie would be safer against XSS.

## Author

Kavach
