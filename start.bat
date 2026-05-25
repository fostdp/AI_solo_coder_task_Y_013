@echo off
echo ========================================
echo    露水凝结与蒸发模拟系统 - 启动器
echo ========================================
echo.

echo [1/3] 检查Node.js环境...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 错误: 未检测到Node.js，请先安装Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)
echo Node.js已安装
echo.

echo [2/3] 进入后端目录并检查依赖...
cd backend

if not exist "node_modules" (
    echo 首次运行，正在安装依赖...
    call npm install
    if %errorlevel% neq 0 (
        echo 依赖安装失败
        pause
        exit /b 1
    )
    echo 依赖安装完成
) else (
    echo 依赖已安装
)
echo.

echo [3/3] 启动后端服务器...
echo ========================================
echo 服务器启动后，请在浏览器中访问:
echo http://localhost:3000
echo ========================================
echo.
echo 按 Ctrl+C 停止服务器
echo.

call npm start

pause
