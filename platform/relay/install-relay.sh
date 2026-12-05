#!/bin/sh
# Run as root on the VPS from the directory containing frps.toml.
set -eu
umask 077
[ "$(id -u)" = 0 ] || { echo "Run the installer as root." >&2; exit 1; }
case "$(uname -m)" in
    x86_64) arch=amd64; digest=daf719b32ca2778770bb92955e231a07414d754378b9af328aa2642862479804 ;;
    aarch64|arm64) arch=arm64; digest=02180b857480302fd934e9ddbd50fe2f73229f99062f88756abc6de9df5e95cf ;;
    *) echo "Unsupported Linux architecture" >&2; exit 1 ;;
esac
for tool in curl sha256sum tar openssl systemctl; do command -v "$tool" >/dev/null; done
systemctl show-environment >/dev/null
cfg=/etc/patrol-relay
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
release=frp_0.72.0_linux_${arch}
curl -fsSL --retry 3 "https://github.com/fatedier/frp/releases/download/v0.72.0/${release}.tar.gz" -o "$work/frp.tgz"
echo "$digest  $work/frp.tgz" | sha256sum -c -
tar xzf "$work/frp.tgz" -C "$work" "$release/frps"
getent passwd patrol-relay >/dev/null || useradd --system --user-group --no-create-home --shell /bin/false patrol-relay
install -d -m 0750 -o root -g patrol-relay "$cfg"
# Stage new credentials together and keep the same identity on subsequent runs.
if [ ! -e "$cfg/relay.key" ] && [ ! -e "$cfg/relay.crt" ]; then
    openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 825 -subj /CN=patrol-relay \
        -addext subjectAltName=DNS:patrol-relay -keyout "$work/relay.key" -out "$work/relay.crt" 2>/dev/null
    install -m 0640 -g patrol-relay "$work/relay.key" "$cfg/relay.key"
    install -m 0644 "$work/relay.crt" "$cfg/relay.crt"
fi
if [ ! -s "$cfg/token" ]; then
    openssl rand -hex 32 > "$work/token"
    install -m 0640 -g patrol-relay "$work/token" "$cfg/token"
fi
install -m 0644 frps.toml "$cfg/frps.toml"
(cd "$cfg" && "$work/$release/frps" verify -c frps.toml)
install -m 0755 "$work/$release/frps" /usr/local/bin/patrol-frps
cat > "$work/patrol-relay.service" <<'UNIT'
[Unit]
Description=Patrol UDP relay
After=network-online.target

[Service]
User=patrol-relay
Group=patrol-relay
WorkingDirectory=/etc/patrol-relay
ExecStart=/usr/local/bin/patrol-frps -c frps.toml
Restart=on-failure
RestartSec=3
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
UNIT
install -m 0644 "$work/patrol-relay.service" /etc/systemd/system/patrol-relay.service
systemctl daemon-reload
systemctl enable patrol-relay.service
systemctl restart patrol-relay.service
sleep 1
systemctl is-active --quiet patrol-relay.service
if command -v ufw >/dev/null && LC_ALL=C ufw status | grep -q '^Status: active'; then
    ufw allow 3479/udp
    ufw allow 8882/udp
elif command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
    for port in 3479/udp 8882/udp; do
        firewall-cmd --add-port="$port"
        firewall-cmd --permanent --add-port="$port"
    done
fi
echo "Relay running. Allow inbound UDP 3479 and 8882 in the VPS provider firewall."
