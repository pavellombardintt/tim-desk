FROM docker.io/library/debian:trixie-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*

# Zscaler intercepts HTTPS towards the internet when the PC is on the corporate network
COPY certs/zscaler-root-ca.crt /usr/local/share/ca-certificates/zscaler-root-ca.crt
RUN update-ca-certificates
ENV PIP_CERT=/etc/ssl/certs/ca-certificates.crt \
    PYTHONUNBUFFERED=1 \
    TIM_DESK_BIND=container

COPY pyproject.toml /src/
COPY tim_desk/ /src/tim_desk/
RUN python3 -m venv /opt/desk && /opt/desk/bin/pip install --no-cache-dir /src && rm -rf /src

EXPOSE 8479 8480 8481
CMD ["/opt/desk/bin/python", "-m", "tim_desk"]
