#!/bin/bash
# End-to-end API smoke test. Usage: bash smoke.sh  (starts a throwaway server on :8011)
cd "$(dirname "$0")"
export DATABASE_URL=sqlite:////tmp/freq-smoke.db UPLOAD_DIR=/tmp/freq-smoke-up JWT_SECRET=test
rm -rf /tmp/freq-smoke.db /tmp/freq-smoke-up
timeout 120 python3 -m uvicorn app.main:app --port 8011 > /tmp/api.log 2>&1 &
SRV=$!
sleep 4
B=http://127.0.0.1:8011
j() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }
T=$(curl -s -XPOST $B/api/auth/register -H 'content-type: application/json' -d '{"email":"a@x.com","password":"password1","display_name":"Jnana"}' | j "d['token']")
T2=$(curl -s -XPOST $B/api/auth/register -H 'content-type: application/json' -d '{"email":"b@x.com","password":"password1","display_name":"Bob"}' | j "d['token']")
echo "search: $(curl -s "$B/api/catalog/search?q=arijit&limit=5" | j "({k:len(v) for k,v in d.items()}, d['top'][:1], d['songs'][0]['artists'])")"
P=$(curl -s -XPOST $B/api/playlists -H "authorization: Bearer $T" -H 'content-type: application/json' -d '{"name":"Chill Vibes","isPublic":false}' | j "d['shareId']")
curl -s -XPOST $B/api/playlists/$P/tracks -H "authorization: Bearer $T" -H 'content-type: application/json' -d '{"tracks":[{"id":"yt:ZT3UuxQQu2w","source":"youtube","videoId":"ZT3UuxQQu2w","title":"Boba, \"Rajkumar\"","artists":[{"name":"Arijit Singh"}],"duration":215}]}' | j "('added', d['added'])"
echo "private as other user: $(curl -s -o /dev/null -w '%{http_code}' $B/api/playlists/$P -H "authorization: Bearer $T2")"
echo "private as guest: $(curl -s -o /dev/null -w '%{http_code}' $B/api/playlists/$P)"
curl -s -XPATCH $B/api/playlists/$P -H "authorization: Bearer $T" -H 'content-type: application/json' -d '{"isPublic":true}' >/dev/null
echo "public as guest: $(curl -s -o /dev/null -w '%{http_code}' $B/api/playlists/$P)"
curl -s $B/api/playlists/$P/export.csv; echo
curl -s -o /tmp/w.png $B/api/playlists/$P/wavecode.png; curl -s -o /tmp/q.png $B/api/playlists/$P/qr.png
echo "scan: $(curl -s -XPOST $B/api/scan/wavecode -F file=@/tmp/w.png) expected $P"
echo "admin as admin: $(curl -s -o /dev/null -w '%{http_code}' $B/api/admin/stats -H "authorization: Bearer $T")"
echo "admin as user: $(curl -s -o /dev/null -w '%{http_code}' $B/api/admin/stats -H "authorization: Bearer $T2")"
ffmpeg -v error -f lavfi -i sine=d=3 -y /tmp/t.mp3
echo "upload: $(curl -s -XPOST $B/api/uploads -H "authorization: Bearer $T" -F file=@/tmp/t.mp3 -F title='My Song' | head -c 160)"
echo "stream owner: $(curl -s -o /dev/null -w '%{http_code} %{size_download}' "$B/api/uploads/1/stream?token=$T")"
echo "stream range: $(curl -s -o /dev/null -w '%{http_code}' -H 'Range: bytes=0-99' "$B/api/uploads/1/stream?token=$T")"
echo "stream other: $(curl -s -o /dev/null -w '%{http_code}' "$B/api/uploads/1/stream?token=$T2")"
echo "bad upload: $(curl -s -XPOST $B/api/uploads -H "authorization: Bearer $T" -F file=@/tmp/w.png)"
echo "like: $(curl -s -XPOST $B/api/library/likes -H "authorization: Bearer $T" -H 'content-type: application/json' -d '{"id":"up:1","source":"upload","title":"x"}')"
echo "steal like: $(curl -s -XPOST $B/api/library/likes -H "authorization: Bearer $T2" -H 'content-type: application/json' -d '{"id":"up:1","source":"upload","title":"x"}')"
echo "summary: $(curl -s $B/api/library/summary -H "authorization: Bearer $T")"
echo "upnext: $(curl -s "$B/api/catalog/up-next/ZT3UuxQQu2w?hint=Arijit%20Singh" | j "len(d)")"
echo "lyrics: $(curl -s "$B/api/catalog/lyrics/ZT3UuxQQu2w" | head -c 80)"
for e in home charts moods new-releases; do curl -s -o /dev/null -w "$e %{http_code}\n" $B/api/catalog/$e; done
echo "logout: $(curl -s -XPOST $B/api/auth/logout -H "authorization: Bearer $T") then me: $(curl -s -o /dev/null -w '%{http_code}' $B/api/auth/me -H "authorization: Bearer $T")"
echo "tracebacks: $(grep -c Traceback /tmp/api.log)"
grep -A15 Traceback /tmp/api.log | head -30
kill $SRV
