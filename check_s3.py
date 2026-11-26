# """
# Quick script to upload the default profile picture to S3 and verify credentials.

# Run with: uv run check_s3.py
# """

# from botocore.exceptions import BotoCoreError, ClientError

# from config import settings
# from image_utils import _get_s3_client, _upload_to_s3, process_profile_image

# LOCAL_IMAGE_PATH = r"C:\dev\fast_api_blog_website\fastapi_blog\media\profile_pics\e1d38473e03148dfb4490b10254b09e6.jpg"
# S3_KEY = "profile_pics/default.jpg"


# def check_s3_connection():
#     s3 = _get_s3_client()

#     print(f"Bucket: {settings.s3_bucket_name}")
#     print(f"Region: {settings.s3_region}")
#     print()

#     # Upload
#     try:
#         with open(LOCAL_IMAGE_PATH, "rb") as f:
#             image_bytes = f.read()
#         processed_bytes, _file_name = process_profile_image(image_bytes)
#         _upload_to_s3(processed_bytes, S3_KEY)
#     except (BotoCoreError, ClientError) as e:
#         print(f"Upload: FAILED - {e}")
#         return
#     print("Upload: SUCCESS")

#     # Verify the object exists in S3
#     try:
#         s3.head_object(Bucket=settings.s3_bucket_name, Key=S3_KEY)
#         print("Verify: SUCCESS")
#     except (BotoCoreError, ClientError) as e:
#         print(f"Verify: FAILED - {e}")
#         return

#     print()
#     print("Done! default.jpg is in S3.")


# if __name__ == "__main__":
#     check_s3_connection()
"""
Quick script to verify S3 delete permission.

Run with: uv run check_s3_delete.py

Uploads a temporary test file, deletes it, then confirms it is gone.
default.jpg is never touched.
"""

from botocore.exceptions import BotoCoreError, ClientError

from config import settings
from image_utils import _get_s3_client, _upload_to_s3, process_profile_image

LOCAL_IMAGE_PATH = r"C:\dev\fast_api_blog_website\fastapi_blog\media\profile_pics\e1d38473e03148dfb4490b10254b09e6.jpg"
S3_TEST_KEY = "profile_pics/_delete_test.jpg"


def check_s3_delete():
    s3 = _get_s3_client()

    print(f"Bucket: {settings.s3_bucket_name}")
    print(f"Test key: {S3_TEST_KEY}")
    print()

    # Step 1: upload a temporary test file
    try:
        with open(LOCAL_IMAGE_PATH, "rb") as f:
            image_bytes = f.read()
        processed_bytes, _file_name = process_profile_image(image_bytes)
        _upload_to_s3(processed_bytes, S3_TEST_KEY)
    except (BotoCoreError, ClientError) as e:
        print(f"Upload: FAILED - {e}")
        return
    print("Upload: SUCCESS")

    # Step 2: delete it
    try:
        s3.delete_object(Bucket=settings.s3_bucket_name, Key=S3_TEST_KEY)
    except (BotoCoreError, ClientError) as e:
        print(f"Delete: FAILED - {e}")
        return
    print("Delete: SUCCESS")

    # Step 3: confirm it is really gone
    try:
        s3.head_object(Bucket=settings.s3_bucket_name, Key=S3_TEST_KEY)
        print("Verify: FAILED - file still exists")
    except ClientError as e:
        code = e.response["Error"]["Code"]
        if code in ("404", "NoSuchKey", "NotFound"):
            print("Verify: SUCCESS - file is gone")
        else:
            print(f"Verify: could not confirm ({code}), but delete reported success")
    except BotoCoreError as e:
        print(f"Verify: FAILED - {e}")
        return

    print()
    print("Delete test passed!")


if __name__ == "__main__":
    check_s3_delete()