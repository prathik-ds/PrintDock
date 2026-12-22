@echo off
title PrintDock — Local Wi-Fi Print Server
cd /d "%~dp0"

echo ====================================================
echo   PrintDock - Local Wi-Fi Print Server
echo ====================================================
echo.

for /f "delims=" %%i in ('node -e "const os=require('os');const ifs=os.networkInterfaces();let ip='127.0.0.1';for(const[n,a]of Object.entries(ifs)){if(!a)continue;for(const x of a){if(x.family==='IPv4'&&!x.internal){ip=x.address;if(/wi-fi|wifi|wlan/i.test(n)){console.log(ip);process.exit(0);}}}}console.log(ip);"') do set LOCAL_IP=%%i

echo   Open on any phone/laptop on your Wi-Fi:
echo     http://%LOCAL_IP%
echo     (or http://%LOCAL_IP%:3000 if port 80 is busy)
echo     (or http://printshop.local)
echo.
echo   Press Ctrl+C to stop the server.
echo ====================================================
echo.

node server/index.js
pause
