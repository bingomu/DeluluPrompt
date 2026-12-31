[Setup]
AppName=DeluluPrompt
AppVersion=2.3.4
AppPublisher=Genzo
DefaultDirName={autopf}\DeluluPrompt
DefaultGroupName=DeluluPrompt
OutputDir=..\release-win
OutputBaseFilename=DeluluPrompt-2.3.4-win-x64-Setup
Compression=lzma2/max
SolidCompression=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern

[Files]
Source: "publish\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\DeluluPrompt"; Filename: "{app}\DeluluPrompt.exe"
Name: "{group}\3分钟上手指南（安装与DeepSeek配置）"; Filename: "{app}\3分钟上手指南（点我打开）.html"
Name: "{autodesktop}\DeluluPrompt"; Filename: "{app}\DeluluPrompt.exe"

[Run]
Filename: "{app}\3分钟上手指南（点我打开）.html"; Description: "打开 3 分钟上手指南（含 DeepSeek 充值与 Key 教程）"; Flags: shellexec postinstall skipifsilent
Filename: "{app}\DeluluPrompt.exe"; Description: "启动 DeluluPrompt 妄想提示"; Flags: nowait postinstall skipifsilent
