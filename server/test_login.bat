@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
echo ===== Test login =====
curl -s -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"test@example.com\",\"password\":\"password123\"}"
echo.