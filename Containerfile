# PROTOTYPE (ticket "Accesso alla rete TIM da un container invece che dalla VM"): throwaway, not the real Desk.
FROM docker.io/library/debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates curl gnupg strongswan-swanctl strongswan-charon libstrongswan-standard-plugins \
      libcharon-extra-plugins libcharon-extauth-plugins \
      vpnc-scripts openconnect python3 python3-pacparser iproute2 iputils-ping dnsutils procps less \
 && rm -rf /var/lib/apt/lists/*

# Zscaler intercepts HTTPS towards the internet when the PC is on the corporate network
COPY certs/zscaler-root-ca.crt /usr/local/share/ca-certificates/zscaler-root-ca.crt
RUN update-ca-certificates

RUN curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg \
 && echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" > /etc/apt/sources.list.d/google-cloud-sdk.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends google-cloud-cli google-cloud-cli-gke-gcloud-auth-plugin kubectl \
 && rm -rf /var/lib/apt/lists/*
ENV CLOUDSDK_CORE_CUSTOM_CA_CERTS_FILE=/etc/ssl/certs/ca-certificates.crt

COPY desk/ /desk/
RUN chmod +x /desk/*.sh && cp /desk/charon-desk.conf /etc/strongswan.d/charon-desk.conf

EXPOSE 8480 8481
CMD ["/desk/entrypoint.sh"]
