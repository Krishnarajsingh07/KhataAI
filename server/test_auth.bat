@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
echo ===== Test bad token =====
curl -s -o NUL -w "%%{http_code}\n" http://localhost:5000/api/customers -H "Authorization: Bearer not.a.token"
echo.
echo ===== Test valid token =====
curl -s -o NUL -w "%%{http_code}\n" http://localhost:5000/api/customers -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZiMjZhMzU5NjljZmRjNDYwY2Y1NzBmNSIsImlhdCI6MTc5NzY5NDI5OCwiZXhwIjoxNzk4Mjk5MDk4LCJhdWQiOiJraGF0YWFpLXdlYiIsImlzcyI6ImtoYXRhYWktYXBpIn0.VEl6zhXZYG35Ux09A04XsRGjBmhtGavUtW2xwuWXbQk"
echo.