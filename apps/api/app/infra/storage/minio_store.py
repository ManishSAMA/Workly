"""MinioMediaStore: MinIO through the S3 API (boto3)."""

import boto3
from botocore.exceptions import ClientError

from app.core.config import settings


class MinioMediaStore:
    """S3-compatible store for photos and voice audio."""

    def __init__(self) -> None:
        self._s3 = boto3.client(
            "s3",
            endpoint_url=settings.media_s3_endpoint,
            aws_access_key_id=settings.media_s3_access_key,
            aws_secret_access_key=settings.media_s3_secret_key.get_secret_value(),
            region_name="us-east-1",
        )
        self._bucket = settings.media_s3_bucket

    def presign_put(self, key: str, content_type: str, max_bytes: int, expires_s: int = 900) -> str:
        return self._s3.generate_presigned_url(
            "put_object", Params={"Bucket": self._bucket, "Key": key, "ContentType": content_type}, ExpiresIn=expires_s
        )

    def put(self, key: str, data: bytes, content_type: str) -> None:
        self._s3.put_object(Bucket=self._bucket, Key=key, Body=data, ContentType=content_type)

    def presign_get(self, key: str, expires_s: int = 900) -> str:
        return self._s3.generate_presigned_url(
            "get_object", Params={"Bucket": self._bucket, "Key": key}, ExpiresIn=expires_s
        )

    def delete(self, key: str) -> None:
        self._s3.delete_object(Bucket=self._bucket, Key=key)

    def head(self, key: str) -> dict | None:
        try:
            return self._s3.head_object(Bucket=self._bucket, Key=key)
        except ClientError:
            return None
