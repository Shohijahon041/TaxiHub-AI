@echo off
echo ====================================
echo   TaxiHub Server - Auto Start
echo ====================================

:: WiFi avtomatik ulanish (telefon hotspot)
netsh wlan connect name="TaxiHub-Server" 2>nul
timeout /t 3 /nobreak >nul

:: Server ishga tushirish
cd /d C:\Users\User\taxihub-app
pm2 start ecosystem.config.js 2>nul
if %errorlevel% neq 0 (
    pm2 delete all 2>nul
    pm2 start ecosystem.config.js
)
pm2 save 2>nul

echo.
echo ✅ Server ishga tushdi!
echo 📱 WiFi: TaxiHub-Server ga ulanishga harakat qildi
echo.
pm2 status
echo.
pause
