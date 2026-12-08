import time
import uuid
import logging
from starlette.middleware.base import BaseHTTPMiddleware
from fastapi import Request, Response
from app.core.logging_config import request_id_ctx, client_ip_ctx

logger = logging.getLogger("http.access")

class LoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        # 1. กำหนด Request ID และ Client IP ใน ContextVar
        req_id = request.headers.get("X-Request-ID", str(uuid.uuid4())[:8])
        client_ip = request.client.host if request.client else "-"
        
        token_req = request_id_ctx.set(req_id)
        token_ip = client_ip_ctx.set(client_ip)

        start_time = time.perf_counter()

        # Log Request In
        logger.info(
            f"--> {request.method} {request.url.path}"
            + (f"?{request.url.query}" if request.url.query else "")
        )

        try:
            response = await call_next(request)
            process_time_ms = (time.perf_counter() - start_time) * 1000.0

            # Log Response Out
            status_code = response.status_code
            log_msg = f"<-- {request.method} {request.url.path} {status_code} ({process_time_ms:.2f}ms)"

            if status_code >= 500:
                logger.error(log_msg)
            elif status_code >= 400:
                logger.warning(log_msg)
            else:
                logger.info(log_msg)

            # แนบ Header กลับไปใน Response เพื่อใช้ Trace และ Debug
            response.headers["X-Request-ID"] = req_id
            response.headers["X-Process-Time"] = f"{process_time_ms:.2f}ms"

            return response

        except Exception as exc:
            process_time_ms = (time.perf_counter() - start_time) * 1000.0
            logger.exception(
                f"<-- EXCEPTION on {request.method} {request.url.path} after {process_time_ms:.2f}ms: {exc}"
            )
            raise exc
        finally:
            request_id_ctx.reset(token_req)
            client_ip_ctx.reset(token_ip)
