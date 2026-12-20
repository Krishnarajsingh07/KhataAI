@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
echo ===== Testing login with email/password - checking redaction in logs =====
curl -s -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"test@example.com\",\"password\":\"secret123\"}"
echo.
echo ===== Testing OTP request with phone - checking redaction in logs =====
curl -s -X POST http://localhost:5000/api/auth/otp/request -H "Content-Type: application/json" -d "{\"phone\":\"9999999999\"}"
echo.
echo ===== Testing login with bad email - should be 400 =====
curl -s -o NUL -w "%%{http_code}\n" http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"invalid\",\"password\":\"x\"}"
echo.
echo ===== Done =====