@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
echo ===== Test wrong audience token =====
curl -s -o NUL -w "%%{http_code}\n" http://localhost:5000/api/auth/me -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IngiLCJpYXQiOjE3OTc2OTUxMDIsImF1ZCI6Indyb25nIiwiaXNzIjoia2hhdGFhaS1hcGkifQ.oRiRELeAja4yJTiO-WLxlSkvRfHkIdoNpPAjeQ1f23o"
echo.