# Deploy lên VPS (pm2 + nginx)

Tài liệu này ghi lại cách site `hoinhompick.team` đang chạy trên VPS thật.

## 1. Trạng thái hiện tại

| Thành phần | Giá trị |
|---|---|
| VPS | Ubuntu 24.04, 4 vCPU / 8 GB RAM, Node v20.20.1, pnpm 10.33.0 |
| Code | `/root/hoinhompick` |
| Process | `pm2` name `hoinhompick` → `next start -p 3008 -H 127.0.0.1` |
| Internal URL | `http://127.0.0.1:3008` |
| Reverse proxy | nginx site `hoinhompick.team` → `127.0.0.1:3008` |
| SSL | Let's Encrypt `/etc/letsencrypt/live/hoinhompick.team/` (certbot tự renew) |
| DNS | Cloudflare (Proxy) → origin IP VPS |
| Cron | `/usr/local/bin/fm-cron.sh` (xem mục 5) |
| Health check | `GET /api/health` → `{"status":"ok"}` |

Luồng request: `Cloudflare (proxy)` → `nginx :443` → `127.0.0.1:3008` (Next.js).

> Port 3008 được chọn vì 3000–3006, 3100, 4001, 4002 trên VPS đã bị app khác chiếm.
> App bind `127.0.0.1` nên không lộ trực tiếp ra Internet (UFW chỉ mở 22/80/443).
>
> Bản deploy trước ở `/root/freeminigame` (port 3007) đã `pm2 stop` — vẫn còn trên đĩa,
> xoá hẳn bằng `pm2 delete freeminigame && rm -rf /root/freeminigame`.

## 2. Cài lần đầu (đã thực hiện)

```bash
# 1. Upload code (từ máy local, đã bỏ node_modules/.next/.git)
tar -czf fm.tgz --exclude='freeminigame/node_modules' --exclude='freeminigame/.next' \
  --exclude='freeminigame/.git' freeminigame
pscp fm.tgz root@<VPS_IP>:/root/fm.tgz

# 2. Trên VPS
mkdir -p /root/hoinhompick
tar -xzf /root/fm.tgz -C /root/hoinhompick --strip-components=1
cd /root/hoinhompick
chmod 600 .env.local          # chứa service role key, không để 666
pnpm install --frozen-lockfile
pnpm build

# 3. Chạy bằng pm2
PORT=3008 pm2 start pnpm --name hoinhompick -- start -p 3008 -H 127.0.0.1
pm2 save
systemctl is-enabled pm2-root  # phải là "enabled" để sống sau reboot
```

`.env.local` phải tồn tại **trước khi build** vì `NEXT_PUBLIC_*` được nhúng vào bundle
lúc build (đặc biệt `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_*`).

## 3. Cập nhật code (deploy lần sau)

Repo `https://github.com/kendychen/freeminigame.git` là **public**, VPS đã clone sẵn
(`/root/hoinhompick` là git repo, nhánh `main`). Quy trình cập nhật:

```bash
ssh root@<VPS_IP>
cd /root/hoinhompick
git pull --ff-only                 # lấy bản mới nhất từ GitHub
pnpm install --frozen-lockfile     # bỏ qua nếu không đổi package.json
pnpm build
pm2 restart hoinhompick
curl -s localhost:3008/api/health
```

Nếu đổi `next.config.ts` hoặc thêm env `NEXT_PUBLIC_*` → **bắt buộc build lại**.
Nếu chỉ đổi biến server-side (vd `CRON_SECRET`) → chỉ cần `pm2 restart hoinhompick`.
`.env.local` **không** nằm trong git nên `git pull` không ghi đè file này.

Cài lại từ đầu bằng git (khi cần dựng sạch):

```bash
pm2 stop hoinhompick
mv /root/hoinhompick /root/hoinhompick.old   # giữ để rollback
git clone --depth 1 https://github.com/kendychen/freeminigame.git /root/hoinhompick
cp /root/hoinhompick.old/.env.local /root/hoinhompick/ && chmod 600 /root/hoinhompick/.env.local
cd /root/hoinhompick && pnpm install --frozen-lockfile && pnpm build
pm2 start hoinhompick
```


## 4. nginx

File thật: `/etc/nginx/sites-available/hoinhompick.team` (symlink trong `sites-enabled/`).
Backup trước mỗi lần sửa: `/root/backups-nginx/`.

```bash
cp -a /etc/nginx/sites-available/hoinhompick.team /root/backups-nginx/hoinhompick.team.bak.$(date +%Y%m%d-%H%M%S)
# sửa file...
nginx -t && systemctl reload nginx
```

Cấu hình đang dùng (rút gọn): `location /` → `proxy_pass http://127.0.0.1:3008`,
`client_max_body_size 25m`, `proxy_read_timeout 120s`, cộng block riêng
`location = /pickleball.mobileconfig` vẫn trỏ app cũ `:3003` (của `/root/pickleballmr`).

## 5. Cron (thay Vercel Cron)

Script versioned: `deploy/fm-cron.sh` → copy lên `/usr/local/bin/fm-cron.sh`.

```bash
crontab -e
```

```cron
0 3 * * *   /usr/local/bin/fm-cron.sh quick  >> /var/log/fm-cron.log 2>&1
15 * * * *  /usr/local/bin/fm-cron.sh videos >> /var/log/fm-cron.log 2>&1
```

Lưu ý: `quick-cleanup` đọc `process.env.CRON_SECRET`, còn `videos-refresh` đọc
`app_settings.cron_secret` trong DB (fallback env) — script tự lấy cả hai.
Đổi port thì phải sửa `BASE` trong script (mặc định `http://127.0.0.1:3008`).

## 6. Cloudflare

DNS đang proxy qua Cloudflare, origin = IP VPS.

1. DNS → A `hoinhompick.team` = IP VPS, **Proxied**.
2. SSL/TLS → mode **Full (strict)** (VPS đã có cert Let's Encrypt hợp lệ).
3. Nên bật "Always Use HTTPS"; nginx cũng đã trả 301 từ :80.
4. Nhớ **bỏ domain khỏi Vercel** để tránh xung đột.

## 7. Sự cố thường gặp

| Triệu chứng | Nguyên nhân / cách xử lý |
|---|---|
| 502 Bad Gateway | App chết: `pm2 list`, `pm2 logs hoinhompick --lines 50` |
| 402 từ Vercel | Domain còn trỏ Vercel hoặc Cloudflare chưa đổi origin |
| `EADDRINUSE` | Port bị chiếm: `ss -tlnp \| grep 3008` chọn port khác |
| Build OOM | VPS nhỏ: thêm swap `fallocate -l 2G /swapfile && mkswap /swapfile && swapon /swapfile` |
| `/api/cron/*` 401 | Secret sai: env `CRON_SECRET` vs `app_settings.cron_secret` |
| Trang trắng, thiếu CSS | Thiếu `pnpm build` lại sau khi deploy |
