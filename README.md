# FastAPI Blog

A multi-user blog backend built with FastAPI. Users can register, log in, write posts, like posts and upload a profile picture. The project is deployed on AWS (EC2, S3, IAM) behind Nginx.

Repository: https://github.com/kavach-agarwal/Fast_api_blog

## What it does

- User registration and login with token-based authentication
- Passwords are hashed with Argon2, never stored in plain text
- Create and read posts, and like posts
- Profile pictures are resized to 300x300 and stored in Amazon S3
- Interactive API documentation at `/docs` (Swagger UI)
- Database schema is managed with Alembic migrations

## Tech stack

| Part               | Tool                                             |
| ------------------ | ------------------------------------------------ |
| Web framework      | FastAPI, served by Uvicorn                       |
| Database           | MySQL, accessed with async SQLAlchemy (aiomysql) |
| Migrations         | Alembic                                          |
| File storage       | Amazon S3 (boto3)                                |
| Password hashing   | Argon2                                           |
| Package management | uv                                               |
| Hosting            | AWS EC2 (Ubuntu 24.04), Nginx, systemd           |

## Architecture

Browser -> Nginx (port 80) -> Uvicorn / FastAPI (127.0.0.1:8000) -> MySQL and S3.

- Nginx is the only public entry point. It serves `/static/` files directly from disk and forwards everything else to the app.
- Uvicorn listens on localhost only, so it cannot be reached from the internet directly.
- systemd runs the app as a service, so it starts on boot and restarts if it crashes.
- On EC2 the app gets S3 permission from an IAM role, so no AWS access keys are stored on the server.

## Run it locally

You need Python, MySQL and [uv](https://docs.astral.sh/uv/).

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
```

Never commit `.env` to Git. Use a long random value for `SECRET_KEY`, for example the output of `openssl rand -hex 32`. If your database password contains special characters such as `$`, write them URL-encoded in `DATABASE_URL` (`$` becomes `%24`).

Create the tables and start the app:

```bash
uv run alembic upgrade head
uv run uvicorn main:app --reload
```

Open http://127.0.0.1:8000/docs.

### Optional: load sample data

```bash
uv run python populate_db.py
```

This creates 6 sample users and 45 posts and uploads their profile pictures from `populate_images/`. Run it once on an empty database. Running it twice fails because the users already exist.

## Deploy on AWS EC2

This is the setup used for the live deployment.

1. Launch an Ubuntu 24.04 EC2 instance and allow ports 22 (SSH) and 80 (HTTP) in its Security Group.
2. Install the packages: `sudo apt install nginx mysql-server git python3-venv`, and install `uv`.
3. Create the MySQL database and a dedicated database user (do not use MySQL `root` for the app).
4. Clone the repo to `/var/www/fastapi-blog`, run `uv sync`, and create the `.env` file on the server.
5. Run `uv run alembic upgrade head`.
6. Create a systemd service that runs `.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000` and enable it.
7. Configure Nginx to serve `/static/` from the `static` folder and proxy everything else to `127.0.0.1:8000`.
8. Create an IAM role with a policy limited to your bucket, and attach it to the instance. Remove the S3 key lines from the server's `.env`.
9. On a small instance (about 1 GB RAM), add a swap file so MySQL is not killed when memory runs low.

## Known limitations

- Single server: if the instance is down, the site is down.
- The database runs on the same machine as the app. A managed database such as Amazon RDS would be the next step.
- The site uses plain HTTP. HTTPS with a domain name is the first improvement planned.
- The public IP changes when the instance is stopped and started, unless an Elastic IP or domain is attached.

## Author

Kavach
