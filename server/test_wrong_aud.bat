@echo off
cd C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\server
node -e "require('dotenv').config(); const j=require('jsonwebtoken'); const t=j.sign({id:'x'},process.env.JWT_SECRET,{algorithm:'HS256',issuer:'khataai-api',audience:'wrong'}); console.log(t)"