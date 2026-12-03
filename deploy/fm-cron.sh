#!/bin/bash
# Cron cho các endpoint /api/cron/* (thay cho Vercel Cron).
# Cài trên VPS tại /usr/local/bin/fm-cron.sh (chmod +x).
# Crontab:
#   0 3 * * *   /usr/local/bin/fm-cron.sh quick  >> /var/log/fm-cron.log 2>&1
#   15 * * * *  /usr/local/bin/fm-cron.sh videos >> /var/log/fm-cron.log 2>&1
set -u
APP_DIR="${APP_DIR:-/root/hoinhompick}"
BASE="${BASE:-http://127.0.0.1:3008}"
cd "$APP_DIR" || exit 1

getenv() { grep "^$1=" .env.local | head -1 | cut -d= -f2- | tr -d '\r"'; }
curlpost() { curl -s -m 180 -X POST -H "Authorization: Bearer $2" "$BASE/api/cron/$1"; echo; }

TASK="${1:-all}"
echo "[fm-cron] $(date -Is) task=$TASK"

case "$TASK" in
  quick)
    # quick-cleanup đọc process.env.CRON_SECRET
    curlpost quick-cleanup "$(getenv CRON_SECRET)"
    ;;
  videos)
    # videos-refresh đọc secret từ bảng app_settings (fallback env.CRON_SECRET)
    SDB=$(curl -s -m 20 "$(getenv NEXT_PUBLIC_SUPABASE_URL)/rest/v1/app_settings?key=eq.cron_secret&select=value" \
      -H "apikey: $(getenv SUPABASE_SERVICE_ROLE_KEY)" \
      -H "Authorization: Bearer $(getenv SUPABASE_SERVICE_ROLE_KEY)" \
      | grep -o '"value":"[^"]*"' | head -1 | cut -d'"' -f4)
    [ -z "$SDB" ] && SDB=$(getenv CRON_SECRET)
    curlpost videos-refresh "$SDB"
    ;;
  *)
    curlpost quick-cleanup "$(getenv CRON_SECRET)"
    ;;
esac
