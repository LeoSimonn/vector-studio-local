@echo off
title Unlimited-SVG Local Studio
cd /d "%~dp0"
echo ====================================================
echo   Unlimited-SVG Studio (AMD Radeon RX 6700 XT Vulkan)
echo ====================================================
echo.
echo Iniciando llama-server e a interface web em http://127.0.0.1:7860 ...
echo Para encerrar tudo, pressione Ctrl+C ou feche esta janela.
echo.
python server.py --manage-llama --open-browser
pause
