FROM docker.io/library/node:22-slim AS web

# Zscaler intercepts HTTPS towards the internet when the PC is on the corporate network
COPY certs/zscaler-root-ca.crt /usr/local/share/ca-certificates/zscaler-root-ca.crt
ENV NODE_EXTRA_CA_CERTS=/usr/local/share/ca-certificates/zscaler-root-ca.crt
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
COPY tim_desk/static/messages.json /src/tim_desk/static/messages.json
COPY web/index.html web/tsconfig.json web/vite.config.ts ./
COPY web/src/ ./src/
RUN npm run build

FROM docker.io/library/debian:trixie-slim

# strongSwan for the 1st level, openconnect for the 2nd, iproute2 for their routing
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates curl gnupg python3 python3-venv iproute2 \
      strongswan-swanctl strongswan-charon libstrongswan-standard-plugins libcharon-extra-plugins \
      libcharon-extauth-plugins openconnect vpnc-scripts \
 && rm -rf /var/lib/apt/lists/*

# Zscaler intercepts HTTPS towards the internet when the PC is on the corporate network
COPY certs/zscaler-root-ca.crt /usr/local/share/ca-certificates/zscaler-root-ca.crt
RUN update-ca-certificates
ENV PIP_CERT=/etc/ssl/certs/ca-certificates.crt \
    CLOUDSDK_CORE_CUSTOM_CA_CERTS_FILE=/etc/ssl/certs/ca-certificates.crt \
    PYTHONUNBUFFERED=1 \
    TIM_DESK_BIND=container

# gcloud for the gcloud login
RUN curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg \
 && echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" > /etc/apt/sources.list.d/google-cloud-sdk.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends google-cloud-cli \
 && rm -rf /var/lib/apt/lists/*

COPY container/charon-desk.conf /etc/strongswan.d/charon-desk.conf
COPY container/vpnc-wrapper.sh container/pin-excludes.sh /opt/desk/network/
RUN chmod +x /opt/desk/network/*.sh

# node with postman-runtime for the Calls section: the collections' scripts run as in Postman
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
RUN apt-get update \
 && apt-get install -y --no-install-recommends nodejs npm \
 && rm -rf /var/lib/apt/lists/*
COPY container/calls/package.json container/calls/package-lock.json /opt/desk/calls/
RUN cd /opt/desk/calls && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY container/calls/run.js /opt/desk/calls/

COPY pyproject.toml /src/
COPY tim_desk/ /src/tim_desk/
RUN python3 -m venv /opt/desk && /opt/desk/bin/pip install --no-cache-dir /src && rm -rf /src
COPY --from=web /src/web/dist /opt/desk/web

EXPOSE 8479 8480 8481
CMD ["/opt/desk/bin/python", "-m", "tim_desk"]
