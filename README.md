# GuitarAnalyze · 弦拍

在六线谱上点一个音，视频就跳到演奏这一音的位置。放慢速度看右手怎么拨弦，同时在指板上看清左手已经按好的和弦。

**[下载 macOS 版 v2.0.0](https://github.com/john2-ui/GuitarAnalyze/releases/download/v2.0.0/GuitarAnalyze-v2.0.0-macOS-arm64.zip)**　·　[查看版本与校验文件](https://github.com/john2-ui/GuitarAnalyze/releases/latest)　·　[练习指南](docs/PRACTICE.md)　·　[加歌与校谱](docs/DEVELOPMENT.md)

适用于 Apple 芯片 Mac，macOS 13 及以上。解压后打开 **弦拍.app**。三首演奏视频、同步六线谱和合成音均已内置，练习时无需联网。应用使用本机临时签名，未经 Apple 公证，macOS 可能限制首次打开。也可以在本机从源码构建。

![Hotel California 第一小节的演奏画面、同步谱面和双手指法](docs/preview.png)

## 先试一小节

1. 点击左上角曲名，选择 **Hotel California**。按 `G` 跳到第 1 小节，点四弦上的第一个 **9**。
2. 指板亮色标出当前拨响的四弦 9 品，浅色保留食指横按与五弦上的无名指。按 `]` 前进一个音，观察手型怎样保持。
3. 在谱面拖选范围开始循环，拖动谱面或底部波形两端的蓝色手柄调整范围，调到 **0.5×**。用空格播放或暂停，按 `,` 和 `.` 逐帧查看动作。
4. 按 **V** 收起视频，把六线谱铺满窗口宽度。按 **T** 显示旋律音，再点右侧小箭头切换首调简谱。按 **J** 或 **K** 后退或前进 10 秒。
5. 按 **C** 显示和弦，跳到第 3 小节对照旋律看 A → Asus4 → A。点击和弦名可定位、查看参考按法并试听。和声根据内置编配推定，部分独奏片段留空。

## 练好一次拍拨同奏

打开《Hotel California》第 17 小节第 2 拍，在视频下面选「双手」。点指板下的「拍拨同奏」，先「慢放一次」，再「循环动作」。结束慢练会恢复之前的速度和循环。画面无法可靠定位时自动退回全景。

练熟后，从循环菜单展开「循环训练」，选择从 50% 起步、每 3 轮增加 5 个百分点、目标 100%。可以加上休息和每轮预备拍。右下角「混音」可单独听合成旋律，或关掉旋律自己弹。

在顶部「跟练」菜单切换观摩、跟练、读谱，也可以预看下一处左手位置。「练习片段」可查看本曲统计和编辑收藏。每首歌的进度保存在本机，重新打开时保持暂停。

## 曲目与功能

| 曲目 | 小节数 | 建议练习 |
| --- | ---: | --- |
| Canon (2025) | 186 | 第 10 小节的换和弦、第 106 小节的双音击弦 |
| Hotel California | 122 | 第 17 小节的拍弦、第 65 小节的人工泛音 |
| Merry Go Round | 224 | 变调夹夹第 3 品，试试第 125 小节的 7/8 拍 |

- 用节拍器预备数拍，保存循环区间和速度，单独听原声、合成音或两者混音。
- 编辑弦位、品位、左右手指法和逐弦力度。视频同步可整体微调，也能单独校准一个拍位。
- 日间、夜间和跟随系统三种外观可选。个人练习片段、指法修改和校准记录保存在本机。
- 部分指法与力度由画面和原声推定，可按自己的弹法调整。当前版本添加新曲需要准备数据并重新构建。

## 从源码构建

在装有 Xcode Command Line Tools 的 Apple 芯片 Mac 上执行以下命令。

```sh
git clone https://github.com/john2-ui/GuitarAnalyze.git
cd GuitarAnalyze
./build.sh site ./build/弦拍.app
codesign --verify --deep --strict --verbose=2 ./build/弦拍.app
open ./build/弦拍.app
```

源码包含完整的三首视频。构建脚本会将 `media/film.mp4.aa` 和 `media/film.mp4.ab` 还原为《Canon》的原始视频并校验 SHA-256。其余两首位于 `site/`。无需 Git LFS 或额外下载素材。

`main.swift` 负责 AppKit 窗口与 WebKit 集成。`site/` 包含播放器、谱面、指法、合成器及曲目数据。`./test.sh` 在独立测试应用中检查视频、声音和本地存储。三曲数据检查另需 Node.js，详见[开发指南](docs/DEVELOPMENT.md)。

## 素材与署名

演奏者为郑晟河（Sungha Jung）。练习谱参考 Songsterr 上的用户编配，并结合演奏画面和原声校订。音乐、演奏视频、谱面及第三方图标的权利归各自权利人所有。图标许可见 [Lucide-LICENSE.txt](site/Lucide-LICENSE.txt)。
