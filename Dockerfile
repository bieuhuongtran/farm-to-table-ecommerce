FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY huong/build.mjs huong/index.html ./
COPY huong/src ./src
COPY huong/assets ./assets
ARG RENDER_EXTERNAL_URL
RUN PUBLIC_SITE_URL="$RENDER_EXTERNAL_URL" node build.mjs

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY kiet/requirements.txt ./kiet/
COPY khoa/requirements.txt ./khoa/
RUN pip install --no-cache-dir -r kiet/requirements.txt -r khoa/requirements.txt "gunicorn>=23,<26" "PyMySQL[rsa]>=1.1,<2"
COPY --from=build /build/dist ./huong/dist
COPY kiet/app.py ./kiet/
COPY khoa/app.py khoa/commerce.py khoa/schema.mysql.sql ./khoa/
COPY khoa/templates ./khoa/templates
COPY khoa/static ./khoa/static
COPY khoa/data/ocop_sonla_public.csv ./khoa/data/
COPY web.py .
RUN mkdir /app/runtime && chown 10001 /app/runtime
ENV HOME=/app/runtime
USER 10001
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-10000} --workers 1 --threads 3 --timeout 120 web:application"]
