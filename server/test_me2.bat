@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
echo ===== Test /me endpoint =====
curl -s http://localhost:5000/api/auth/me -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZiMjZhMzU5NjljZmRjNDYwY2Y1NzBmNSIsImlhdCI6MTc5NzczMjE0NCwiZXhwIjoxNzk4MzM2OTQ0LCJhdWQiOiJraGF0YWFpLXdlYiIsImlzcyI6ImtoYXRhYWktYXBpIn0.EMZVmqCYMPg8eQHGtSN7igM0NiLFPu_2MU6uOWx2Hqg"
echo.