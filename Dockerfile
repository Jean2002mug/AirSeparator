FROM debian:bookworm-slim AS backend
RUN apt-get update && apt-get install -y --no-install-recommends cmake ninja-build g++ libcurl4-openssl-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY CMakeLists.txt .
COPY backend/include backend/include
COPY backend/src backend/src
COPY backend/third_party backend/third_party
RUN cmake -S . -B /build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=OFF \
    && cmake --build /build --parallel 2 && strip /build/airseparator

FROM node:24-bookworm-slim AS frontend
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/index.html frontend/tsconfig.json frontend/vite.config.ts ./
COPY frontend/src src
COPY frontend/public/airlines public/airlines
ENV VITE_PUBLIC_PILOT=true
RUN npm run build

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends nginx-light curl tini \
    && rm -rf /var/lib/apt/lists/*
COPY --from=backend /build/airseparator /usr/local/bin/
COPY backend/third_party/httplib/LICENSE /usr/share/doc/airseparator/httplib-LICENSE
COPY backend/third_party/nlohmann/LICENSE.MIT /usr/share/doc/airseparator/nlohmann-LICENSE
COPY --from=frontend /app/dist /srv/airseparator
COPY deploy/nginx.conf /etc/airseparator/nginx.conf
COPY deploy/start.sh /usr/local/bin/start-pilot
USER 65534:65534
ENV PORT=10000
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s \
    CMD curl -fsS --max-time 3 "http://127.0.0.1:${PORT}/health" || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "/bin/bash", "/usr/local/bin/start-pilot"]
