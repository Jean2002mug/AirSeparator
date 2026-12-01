#!/bin/bash
set -eu
port=${PORT:-10000}
if ! [[ $port =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
    echo 'PORT must be an integer between 1 and 65535' >&2
    exit 1
fi
api_port=8080
if (( port == api_port )); then api_port=8081; fi
export AIRSEPARATOR_AI_PROVIDER=mock
unset GEMINI_API_KEY
sed -e "s/__PORT__/$port/g" -e "s/__API_PORT__/$api_port/g" /etc/airseparator/nginx.conf > /tmp/pilot-nginx.conf

children=()
cleanup() {
    if (( ${#children[@]} )); then
        kill -TERM "${children[@]}" 2>/dev/null || true
        wait || true
    fi
}
trap cleanup EXIT
trap 'exit 0' TERM INT
airseparator "$api_port" 127.0.0.1 &
children+=("$!")
nginx -c /tmp/pilot-nginx.conf -g 'daemon off;' &
children+=("$!")
wait -n || true
echo 'A pilot server stopped unexpectedly' >&2
exit 1
