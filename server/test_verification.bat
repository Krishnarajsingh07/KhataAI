@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
start /b node server.js
timeout /t 4 /nobreak >nul
echo ===== Testing /health endpoint =====
curl -sI http://localhost:5000/health
echo.
echo ===== Testing login with phone/password (should show [REDACTED] in logs) =====
curl -s -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"phone\":\"9999999999\",\"password\":\"secret123\"}"
echo.
echo ===== Testing 404 on /api/does-not-exist =====
curl -s -o NUL -w "%%{http_code}\n" http://localhost:5000/api/does-not-exist
echo.
echo ===== Testing 400 on bad login =====
curl -s -o NUL -w "%%{http_code}\n" http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"phone\":\"123\",\"password\":\"x\"}"
echo.
echo ===== Done =====