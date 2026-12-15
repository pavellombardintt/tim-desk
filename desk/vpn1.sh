#!/bin/sh
# PROTOTYPE: 1st level (FortiGate ZTVPN-BYOD-PLANET), IKEv1 aggressive + PSK + XAuth with strongSwan, with the
# ServCo manual's proposals: P1 AES256/SHA1/DH2, P2 AES192/SHA1 without PFS. Asks for the PingID OTP.
# The swanctl file with PSK and OTP lives only until charon has loaded it.
set -e
. /config/desk.env
PSK_FILE=${PSK_FILE:-/config/vpn1.psk}
[ -s "$PSK_FILE" ] || { echo "missing $PSK_FILE (run set-psk.ps1 on the host)"; exit 1; }
cp /run/resolv.conf.base /etc/resolv.conf
if ! pgrep -x charon >/dev/null; then
  /usr/lib/ipsec/charon >/dev/null 2>&1 &
  sleep 2
fi
if [ -z "$OTP" ]; then
  printf 'OTP PingID: '; stty -echo; read -r OTP; stty echo; echo
fi
umask 077
lan=$(ip -4 route show dev eth0 proto kernel | awk '{print $1; exit}')
mkdir -p /etc/swanctl/conf.d
cat > /etc/swanctl/conf.d/tim1.conf <<EOF
connections {
  # the container's own network (port publishing towards Windows) never enters the tunnel
  lan {
    children {
      lan {
        local_ts = $lan
        remote_ts = $lan
        mode = pass
        start_action = trap
      }
    }
  }
  tim1 {
    version = 1
    aggressive = yes
    remote_addrs = $VPN1_GATEWAY
    proposals = aes256-sha1-modp1024
    vips = 0.0.0.0
    dpd_delay = 30s
    local-psk {
      auth = psk
      id = keyid:$VPN1_GROUP
    }
    local-xauth {
      auth = xauth
      xauth_id = "telecomitalia\\\\$MATRICOLA"
    }
    remote {
      auth = psk
    }
    children {
      tim1 {
        remote_ts = 0.0.0.0/0
        esp_proposals = aes192-sha1
          }
    }
  }
}
secrets {
  ike-tim1 {
    secret = "$(cat "$PSK_FILE")"
  }
  xauth-tim1 {
    id = "telecomitalia\\\\$MATRICOLA"
    secret = "$OTP"
  }
}
EOF
swanctl --load-all --noprompt >/dev/null 2>&1
rm -f /etc/swanctl/conf.d/tim1.conf
swanctl --initiate --ike tim1 --child tim1 --timeout 30 2>&1 | grep -v "^plugin "
# the corporate PAC, fetched at every Connect: the user lane picks each host's exit (direct or proxy) from it
if [ -n "$PAC_URL" ]; then
  curl -fsS --noproxy '*' -m 20 -o /run/tpac.pac.new "$PAC_URL" && mv /run/tpac.pac.new /run/tpac.pac \
    || echo "PAC not downloaded from $PAC_URL: the user lane keeps the previous one (or goes direct)"
fi