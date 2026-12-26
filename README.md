---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: bb1852f2c47b4bc3faa966e06b1a009c_d1af6b5ff95d11f1a94f525400de85a5
    ReservedCode1: bcQdeTJ3oeAEkd5r7pdA4Dl+cLmw5TZL9cyF3lY8xBFFD64GF6jCz5HZJ627KImgkyCY3wSZML/Hku08KRgxMbgjRK3KDWMeeJFB7CYYhT9XHi53xfjCUFcIpYmBGQYIBWl7WFk42MkMQVPe690akV8WUB6LZrC8gfg7tX1gMWq/XdZWIQZk163hcLs=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: bb1852f2c47b4bc3faa966e06b1a009c_d1af6b5ff95d11f1a94f525400de85a5
    ReservedCode2: bcQdeTJ3oeAEkd5r7pdA4Dl+cLmw5TZL9cyF3lY8xBFFD64GF6jCz5HZJ627KImgkyCY3wSZML/Hku08KRgxMbgjRK3KDWMeeJFB7CYYhT9XHi53xfjCUFcIpYmBGQYIBWl7WFk42MkMQVPe690akV8WUB6LZrC8gfg7tX1gMWq/XdZWIQZk163hcLs=
---

# BSCalculator · Brightstar Calculator

一款极简的 Android 科学计算器，经典与科学双模式切换，带历史记录和自定义设置。  
没有广告，不臃肿，工具就该这么纯粹。

## Features

- **双模式**：底部悬浮胶囊一键切换「经典」与「科学」模式
- **科学计算**：sin/cos/tan 及反三角、ln/log、平方根、幂运算、阶乘、倒数、百分比
- **隐式乘法**：`2π` `3x` 自动识别乘号
- **历史记录**：点击复用结果，长按可删除单条记录
- **设置**：外观亮/暗主题、按键震动、按键音效、小数位数、千分位分隔、默认角度单位（DEG/RAD）、清空历史
- **本软件依旧采用Brightstar自创的Aurorasoft 玻璃质感 UI**：分组卡片、弹性动效、悬浮底栏

## Requirements

Android 7.0+（API 24）及以上。低于 Android 12 的设备会自动关闭动画特效以保证流畅度。

## Build & Install

本仓库使用免 Gradle 手动构建流程，依赖 JDK（JBR）与 Android SDK 平台工具。

```powershell
# 1. 克隆后进入工程目录
git clone https://github.com/<your-github>/BrightstarCalculator.git
cd BrightstarCalculator

# 2. 修改 build.ps1 中 $SDK_HOME 为你实际的 Android SDK 路径
#    （例如 C:\Users\Chisjao\AppData\Local\Android\Sdk）

# 3. 执行构建脚本
.\build.ps1 -Verbose

# 4. APK 输出到 dist\BSCalculator-1.0.0.apk
# 5. 连接手机并安装
adb install dist\BSCalculator-1.0.0.apk
```

### 常见问题

| 问题 | 解决 |
|---|---|
| `javac` 找不到 | 检查 `$SDK_HOME\platform-tools\jbr` 是否存在，或指定 JDK 路径 |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | 签名冲突，运行 `adb uninstall com.brightstar.calculator` 后再装 |
| 安装后打开闪退 | 确认手机为 Android 7.0+（API ≥ 24），低版本不支持该应用 |

## Author & License

作者：Brightstar  
更多项目可查看：<https://github.com/chisjaobs-eng>  

*这依旧是一个练手项目，希望它能帮到你。我不请求 star，只希望它被更多人用上。*


QQ群：
```powershell
379229249
```
`BSCalculator完全免费。如果你付费获得，你肯定被骗了。未经允许禁止转载。`