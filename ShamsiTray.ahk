#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent()

; ============================================================
;  تقویم شمسی فارسی در سینی سیستم (AutoHotkey v2.0 + WebView2 - نسخه ۳.۰)
;  فایل را حتماً با انکودینگ UTF-8 ذخیره کنید.
; ============================================================

#Include %A_ScriptDir%\lib\JSON.ahk
#Include %A_ScriptDir%\lib\WebView2\WebView2.ahk

SetWorkingDir(A_ScriptDir)

global AppVersion  := "3.0.0"
global IniPath     := A_ScriptDir "\settings.ini"
global EventsPath  := A_ScriptDir "\events.txt"
global CachePath   := A_ScriptDir "\events_cache.ini"
global WebDistDir  := A_ScriptDir "\web\dist"
global WebDataDir  := EnvGet("LOCALAPPDATA") "\ShamsiTray\WebView2"
global StartupLnk  := A_Startup "\ShamsiTray.lnk"
global VirtualHost := "app.local"

global DefaultApiUrl := "https://holidayapi.ir/jalali/{y}/{m}/{d}"

global FaMonths := ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]
global FaWeek   := ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه"]
global HMonths  := ["محرم", "صفر", "ربیع‌الاول", "ربیع‌الثانی", "جمادی‌الاول", "جمادی‌الثانی", "رجب", "شعبان", "رمضان", "شوال", "ذی‌قعده", "ذی‌حجه"]
global GMonths  := ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
global GWeek    := ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

global ValidThemes := Map(
    "fluent",   { light: "#0067C0", dark: "#60CDFF", bgLight: "#F8F9FC", bgDark: "#1C1E24" },
    "teal",     { light: "#0F766E", dark: "#2DD4BF", bgLight: "#F4FBFA", bgDark: "#0E1918" },
    "aurora",   { light: "#6D28D9", dark: "#A78BFA", bgLight: "#FBF8FF", bgDark: "#131126" },
    "midnight", { light: "#18181B", dark: "#E4E4E7", bgLight: "#FFFFFF", bgDark: "#0C0C0E" },
    "sunset",   { light: "#B45309", dark: "#F59E0B", bgLight: "#FFFBF3", bgDark: "#19140E" },
    "ocean",    { light: "#1D4ED8", dark: "#60A5FA", bgLight: "#F4F8FF", bgDark: "#0C1424" },
    "rose",     { light: "#BE123C", dark: "#FB7185", bgLight: "#FFF6F8", bgDark: "#1A1016" }
)

global Cities := [
    { name: "تهران",     lat: 35.6892, lon: 51.3890, tz: 3.5 },
    { name: "مشهد",      lat: 36.2972, lon: 59.6067, tz: 3.5 },
    { name: "اصفهان",    lat: 32.6539, lon: 51.6660, tz: 3.5 },
    { name: "شیراز",     lat: 29.5918, lon: 52.5837, tz: 3.5 },
    { name: "تبریز",     lat: 38.0962, lon: 46.2738, tz: 3.5 },
    { name: "کرج",       lat: 35.8400, lon: 50.9391, tz: 3.5 },
    { name: "قم",        lat: 34.6416, lon: 50.8746, tz: 3.5 },
    { name: "اهواز",     lat: 31.3183, lon: 48.6706, tz: 3.5 },
    { name: "رشت",       lat: 37.2808, lon: 49.5832, tz: 3.5 },
    { name: "کرمان",     lat: 30.2839, lon: 57.0834, tz: 3.5 },
    { name: "یزد",       lat: 31.8974, lon: 54.3569, tz: 3.5 },
    { name: "کرمانشاه",  lat: 34.3142, lon: 47.0650, tz: 3.5 },
    { name: "ارومیه",    lat: 37.5527, lon: 45.0761, tz: 3.5 },
    { name: "بندرعباس",  lat: 27.1832, lon: 56.2666, tz: 3.5 },
    { name: "ساری",      lat: 36.5633, lon: 53.0601, tz: 3.5 },
    { name: "سنندج",     lat: 35.3149, lon: 46.9988, tz: 3.5 }
]

global Config := {
    ShowEvents:      1,
    ShowPrayer:      1,
    ShowHijri:       1,
    ShowGregorian:   1,
    UseOnlineEvents: 1,
    EventsApiUrl:    DefaultApiUrl,
    HoverDelayMs:    500,
    CityIndex:       1,
    HijriOffset:     0,
    IconStyle:       "badge",
    PopupTheme:      "fluent",
    SyncWinScheme:   1,
    SyncWinAccent:   1,
    ColorScheme:     "dark",
    CustomAccent:    "#0F766E"
}

global BuiltInEventsMap  := Map()
global CustomEventsMap   := Map()
global CustomEventsCount := 0
global OnlineEvents      := []
global OnlineEventsKey   := ""
global OnlineEventsOk    := false
global OnlineFetching    := false
global OnlineLastError   := ""

; WebView2 shared environment & controllers
global WvEnv             := 0
global WvEnvCreating     := false
global WvEnvCallbacks    := []

global PopupGui          := ""
global PopupCtrl         := 0
global PopupCore         := 0
global PopupReady        := false
global PopupInitializing := false
global PopupShowPending  := false
global PopupVisible      := false
global PopupInteracting  := false
global PopupLogicalW     := 356
global PopupLogicalH     := 560
global PopupLastDpr      := 0.0
global PopupShowToken    := 0
global PopupRect         := { left: 0, top: 0, right: 0, bottom: 0 }
global IconRect          := { ok: false, left: 0, top: 0, right: 0, bottom: 0 }
global LastActiveZoneTick := 0
global LastPopupAnchor   := { mx: 0, my: 0, hwnd: 0, uid: 0 }

global SettingsGui       := ""
global SettingsCtrl      := 0
global SettingsCore      := 0
global SettingsReady     := false
global SettingsVisible   := false
global SettingsTab       := "theme"

; Hover state
global HoverPending      := false
global PendingX          := 0
global PendingY          := 0
global PendingHwnd       := 0
global PendingUid        := 0

global LastDateKey       := A_YYYY . A_MM . A_DD
global IconToggle        := false
global LastWinThemeSig   := ""

Init()

; ============================================================
;  راه‌اندازی اولیه
; ============================================================
Init() {
    global LastWinThemeSig

    if !FileExist(WebDistDir "\index.html") {
        MsgBox("فایل رابط کاربری وب یافت نشد:`n" WebDistDir "\index.html`n`nلطفاً ابتدا دستور npm run build را در پوشه web اجرا کنید.", "تقویم شمسی", "Icon!")
        ExitApp()
    }

    LoadConfig()
    LoadAllEvents()
    LoadCachedOnlineEvents()
    BuildTrayMenu()
    A_IconTip := ""
    LastWinThemeSig := GetWindowsThemeSignature()
    RefreshIcon()

    OnMessage(0x404,  TrayNotifyHandler)
    OnMessage(0x001A, SystemThemeChangeHandler) ; WM_SETTINGCHANGE
    OnMessage(0x0320, SystemThemeChangeHandler) ; WM_DWMCOLORIZATIONCOLORCHANGED
    OnExit(CleanupWebViews)

    SetTimer(CheckDayChange, 30000)
    ; Warm up WebView2 popup silently after startup so first hover is instant
    SetTimer(() => EnsurePopupWebView(), -400)
    if (Config.UseOnlineEvents)
        SetTimer(() => FetchOnlineEventsIfNeeded(false), -1200)
}

CleanupWebViews(*) {
    global PopupCtrl, SettingsCtrl
    try {
        if IsObject(PopupCtrl)
            PopupCtrl.Close()
    }
    try {
        if IsObject(SettingsCtrl)
            SettingsCtrl.Close()
    }
}

BuildTrayMenu() {
    A_TrayMenu.Delete()
    A_TrayMenu.Add("نمایش پاپ‌آپ", (*) => ShowPopupNearTray())
    A_TrayMenu.Add("تنظیمات و تم...", (*) => OpenSettings("theme"))
    A_TrayMenu.Add("بروزرسانی رویدادهای آنلاین", (*) => ManualRefreshOnline())
    A_TrayMenu.Add("ویرایش رویدادهای سفارشی", (*) => OpenEventsFile())
    A_TrayMenu.Add("بروزرسانی آیکون", (*) => RefreshAll())
    A_TrayMenu.Add()
    A_TrayMenu.Add("شروع خودکار با ویندوز", ToggleStartup)
    if FileExist(StartupLnk)
        A_TrayMenu.Check("شروع خودکار با ویندوز")
    A_TrayMenu.Add()
    A_TrayMenu.Add("راه‌اندازی مجدد", (*) => Reload())
    A_TrayMenu.Add("خروج", (*) => ExitApp())
}

ManualRefreshOnline() {
    FetchOnlineEventsIfNeeded(true)
    PushEventsUpdate()
    SendToastToAll("رویدادهای روز بروزرسانی شد.")
}

ToggleStartup(*) {
    if FileExist(StartupLnk) {
        try FileDelete(StartupLnk)
        A_TrayMenu.Uncheck("شروع خودکار با ویندوز")
    } else {
        FileCreateShortcut(A_ScriptFullPath, StartupLnk, A_ScriptDir)
        A_TrayMenu.Check("شروع خودکار با ویندوز")
    }
    if (SettingsReady)
        PushFullState("settings")
}

RefreshIcon() {
    s := GregorianToJalali(Integer(A_YYYY), Integer(A_MM), Integer(A_DD))
    RenderTrayIcon(s.day)
}

RefreshAll() {
    LoadAllEvents()
    LoadCachedOnlineEvents()
    RefreshIcon()
    if (PopupReady)
        PushFullState("popup")
    if (SettingsReady)
        PushFullState("settings")
    if (Config.UseOnlineEvents)
        SetTimer(() => FetchOnlineEventsIfNeeded(false), -200)
}

CheckDayChange() {
    global LastDateKey
    curKey := A_YYYY . A_MM . A_DD
    if (curKey != LastDateKey) {
        LastDateKey := curKey
        RefreshAll()
    }
}

; ============================================================
;  تنظیمات و ذخیره در INI
; ============================================================
LoadConfig() {
    global Config, ValidThemes
    Config.ShowEvents      := ClampInt(IniRead(IniPath, "Display", "ShowEvents", "1"), 0, 1, 1)
    Config.ShowPrayer      := ClampInt(IniRead(IniPath, "Display", "ShowPrayer", "1"), 0, 1, 1)
    Config.ShowHijri       := ClampInt(IniRead(IniPath, "Display", "ShowHijri", "1"), 0, 1, 1)
    Config.ShowGregorian   := ClampInt(IniRead(IniPath, "Display", "ShowGregorian", "1"), 0, 1, 1)
    Config.UseOnlineEvents := ClampInt(IniRead(IniPath, "Events",  "UseOnline", "1"), 0, 1, 1)
    url := Trim(IniRead(IniPath, "Events", "ApiUrl", DefaultApiUrl))
    Config.EventsApiUrl    := (url != "") ? url : DefaultApiUrl
    Config.HoverDelayMs    := ClampInt(IniRead(IniPath, "Behavior", "HoverDelayMs", "500"), 150, 2000, 500)
    Config.CityIndex       := ClampInt(IniRead(IniPath, "Prayer",  "CityIndex", "1"), 1, Cities.Length, 1)
    Config.HijriOffset     := ClampInt(IniRead(IniPath, "Hijri",   "Offset", "0"), -2, 2, 0)

    style := Trim(IniRead(IniPath, "Icon", "Style", "badge"))
    if (style != "badge" && style != "auto" && style != "white" && style != "black")
        style := "badge"
    Config.IconStyle := style

    theme := Trim(IniRead(IniPath, "Theme", "PopupTheme", "fluent"))
    if !ValidThemes.Has(theme)
        theme := "fluent"
    Config.PopupTheme    := theme
    Config.SyncWinScheme := ClampInt(IniRead(IniPath, "Theme", "SyncWinScheme", "1"), 0, 1, 1)
    Config.SyncWinAccent := ClampInt(IniRead(IniPath, "Theme", "SyncWinAccent", "1"), 0, 1, 1)

    scheme := Trim(IniRead(IniPath, "Theme", "ColorScheme", "dark"))
    Config.ColorScheme   := (scheme = "light") ? "light" : "dark"

    accent := Trim(IniRead(IniPath, "Theme", "CustomAccent", "#0F766E"))
    Config.CustomAccent  := RegExMatch(accent, "^#[0-9a-fA-F]{6}$") ? accent : "#0F766E"
}

SaveConfig() {
    IniWrite(Config.ShowEvents,      IniPath, "Display",  "ShowEvents")
    IniWrite(Config.ShowPrayer,      IniPath, "Display",  "ShowPrayer")
    IniWrite(Config.ShowHijri,       IniPath, "Display",  "ShowHijri")
    IniWrite(Config.ShowGregorian,   IniPath, "Display",  "ShowGregorian")
    IniWrite(Config.UseOnlineEvents, IniPath, "Events",   "UseOnline")
    IniWrite(Config.EventsApiUrl,    IniPath, "Events",   "ApiUrl")
    IniWrite(Config.HoverDelayMs,    IniPath, "Behavior", "HoverDelayMs")
    IniWrite(Config.CityIndex,       IniPath, "Prayer",   "CityIndex")
    IniWrite(Config.HijriOffset,     IniPath, "Hijri",    "Offset")
    IniWrite(Config.IconStyle,       IniPath, "Icon",     "Style")
    IniWrite(Config.PopupTheme,      IniPath, "Theme",    "PopupTheme")
    IniWrite(Config.SyncWinScheme,   IniPath, "Theme",    "SyncWinScheme")
    IniWrite(Config.SyncWinAccent,   IniPath, "Theme",    "SyncWinAccent")
    IniWrite(Config.ColorScheme,     IniPath, "Theme",    "ColorScheme")
    IniWrite(Config.CustomAccent,    IniPath, "Theme",    "CustomAccent")
}

ClampInt(val, minV, maxV, fallback) {
    try {
        n := Integer(Trim(String(val)))
        if (n < minV)
            return minV
        if (n > maxV)
            return maxV
        return n
    }
    return fallback
}

; ============================================================
;  تشخیص زنده تم و رنگ تاکید ویندوز
; ============================================================
SystemThemeChangeHandler(wParam, lParam, msg, hwnd) {
    SetTimer(ApplyLiveWindowsTheme, -150)
}

ApplyLiveWindowsTheme() {
    global LastWinThemeSig
    sig := GetWindowsThemeSignature()
    if (sig = LastWinThemeSig)
        return
    LastWinThemeSig := sig
    RefreshIcon()
    UpdateWindowChrome(PopupGui, PopupCtrl)
    UpdateWindowChrome(SettingsGui, SettingsCtrl)
    winTheme := BuildWindowsThemePayload()
    if (PopupReady)
        SendToWeb(PopupCore, Map("type", "theme", "payload", Map("windowsTheme", winTheme)))
    if (SettingsReady)
        SendToWeb(SettingsCore, Map("type", "theme", "payload", Map("windowsTheme", winTheme)))
}

GetWindowsThemeSignature() {
    t := ReadWindowsThemeRaw()
    return t.appsLight "|" t.sysLight "|" t.transparency "|" t.accent
}

ReadWindowsThemeRaw() {
    appsLight    := IsLightTheme("AppsUseLightTheme")
    sysLight     := IsLightTheme("SystemUsesLightTheme")
    transparency := true
    try transparency := (RegRead("HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "EnableTransparency") = 1)

    accentHex := "#0F766E"
    try {
        val := RegRead("HKCU\Software\Microsoft\Windows\DWM", "AccentColor")
        u := val & 0xFFFFFFFF
        r := u & 0xFF
        g := (u >> 8) & 0xFF
        b := (u >> 16) & 0xFF
        accentHex := Format("#{:02X}{:02X}{:02X}", r, g, b)
    } catch {
        try {
            val := RegRead("HKCU\Software\Microsoft\Windows\DWM", "ColorizationColor")
            u := val & 0xFFFFFFFF
            r := (u >> 16) & 0xFF
            g := (u >> 8) & 0xFF
            b := u & 0xFF
            accentHex := Format("#{:02X}{:02X}{:02X}", r, g, b)
        }
    }

    palette := []
    try {
        buf := Buffer(32, 0)
        sz := 32
        rc := DllCall("advapi32\RegGetValueW"
            , "Ptr",   0x80000001
            , "WStr",  "Software\Microsoft\Windows\CurrentVersion\Explorer\Accent"
            , "WStr",  "AccentPalette"
            , "UInt",  0x00000008
            , "UInt*", 0
            , "Ptr",   buf
            , "UInt*", &sz
            , "Int")
        if (rc = 0 && sz >= 32) {
            Loop 8 {
                off := (A_Index - 1) * 4
                r := NumGet(buf, off,     "UChar")
                g := NumGet(buf, off + 1, "UChar")
                b := NumGet(buf, off + 2, "UChar")
                palette.Push(Format("#{:02X}{:02X}{:02X}", r, g, b))
            }
        }
    }

    return { appsLight: appsLight, sysLight: sysLight, transparency: transparency, accent: accentHex, palette: palette }
}

GetActiveScheme() {
    if (Config.SyncWinScheme)
        return IsLightTheme("AppsUseLightTheme") ? "light" : "dark"
    return (Config.ColorScheme = "light") ? "light" : "dark"
}

GetActiveAccentHex() {
    if (Config.SyncWinAccent)
        return ReadWindowsThemeRaw().accent
    t := ValidThemes.Has(Config.PopupTheme) ? ValidThemes[Config.PopupTheme] : ValidThemes["fluent"]
    return (GetActiveScheme() = "dark") ? t.dark : t.light
}

GetActiveBaseBgHex() {
    t := ValidThemes.Has(Config.PopupTheme) ? ValidThemes[Config.PopupTheme] : ValidThemes["fluent"]
    return (GetActiveScheme() = "dark") ? t.bgDark : t.bgLight
}

ColorToWv2(hex, a := 255) {
    h := LTrim(hex, "#")
    r := Integer("0x" SubStr(h, 1, 2))
    g := Integer("0x" SubStr(h, 3, 2))
    b := Integer("0x" SubStr(h, 5, 2))
    return (b << 24) | (g << 16) | (r << 8) | (a & 0xFF)
}

ColorToColorRef(hex) {
    h := LTrim(hex, "#")
    r := Integer("0x" SubStr(h, 1, 2))
    g := Integer("0x" SubStr(h, 3, 2))
    b := Integer("0x" SubStr(h, 5, 2))
    return (b << 16) | (g << 8) | r
}

; ============================================================
;  مدیریت مشترک محیط WebView2 (سبک و کم‌مصرف)
; ============================================================
EnsureWvEnv(cb) {
    global WvEnv, WvEnvCreating, WvEnvCallbacks
    if IsObject(WvEnv) {
        cb(WvEnv)
        return
    }
    WvEnvCallbacks.Push(cb)
    if (WvEnvCreating)
        return
    WvEnvCreating := true

    if !DirExist(WebDataDir)
        DirCreate(WebDataDir)

    opts := {
        AdditionalBrowserArguments: "--disable-features=Translate,msWebOOUI,msPdfOOUI,MediaRouter,AutofillServerCommunication --disable-background-networking --no-first-run --disable-sync"
    }
    p := WebView2.CreateEnvironmentAsync(opts, WebDataDir)
    p.then(OnEnvCreated, OnEnvFailed)
}

OnEnvCreated(env) {
    global WvEnv, WvEnvCreating, WvEnvCallbacks
    WvEnv := env
    WvEnvCreating := false
    cbs := WvEnvCallbacks
    WvEnvCallbacks := []
    for cb in cbs
        cb(env)
}

OnEnvFailed(err) {
    global WvEnvCreating, WvEnvCallbacks
    WvEnvCreating := false
    WvEnvCallbacks := []
    MsgBox("راه‌اندازی WebView2 ناموفق بود.`nلطفاً از نصب Microsoft Edge WebView2 Runtime اطمینان حاصل کنید.`n`n" err.Message, "تقویم شمسی", "Icon!")
}

ConfigureCoreWebView(core, ctrl, viewName) {
    s := core.Settings
    s.AreDefaultContextMenusEnabled := false
    s.AreDevToolsEnabled            := false
    s.IsStatusBarEnabled            := false
    s.IsZoomControlEnabled          := false
    s.AreBrowserAcceleratorKeysEnabled := false

    try ctrl.DefaultBackgroundColor := ColorToWv2(GetActiveBaseBgHex(), 255)
    core.SetVirtualHostNameToFolderMapping(VirtualHost, WebDistDir, WebView2.HOST_RESOURCE_ACCESS_KIND.ALLOW)
    core.add_WebMessageReceived((sender, args) => HandleWebMessage(args, viewName))
    try core.add_ProcessFailed((sender, args) => HandleWebProcessFailed(args, viewName))
    core.Navigate("https://" VirtualHost "/index.html#" viewName)
}

IsCtrlAlive(ctrl) {
    if !IsObject(ctrl)
        return false
    try {
        h := ctrl.ParentWindow
        return (h != 0)
    }
    return false
}

SafeFillCtrl(ctrl, hwnd) {
    if (!IsObject(ctrl) || !hwnd)
        return false
    try {
        rc := Buffer(16, 0)
        if DllCall("user32\GetClientRect", "Ptr", hwnd, "Ptr", rc) {
            ctrl.Bounds := rc
            return true
        }
    }
    return false
}

ResetPopupWebView(resetEnv := false) {
    global WvEnv, PopupCtrl, PopupCore, PopupReady, PopupInitializing, PopupVisible, PopupInteracting
    PopupVisible      := false
    PopupInteracting  := false
    PopupReady        := false
    PopupInitializing := false
    SetTimer(CheckHoverLeave, 0)
    if IsObject(PopupCtrl)
        try PopupCtrl.Close()
    PopupCtrl := 0
    PopupCore := 0
    if (resetEnv)
        WvEnv := 0
}

HandleWebProcessFailed(args, viewName) {
    kind := 0
    try kind := args.ProcessFailedKind
    ; 0 = BROWSER_PROCESS_EXITED -> reset shared env too
    isBrowserExit := (kind = 0)
    if (viewName = "popup") {
        SetTimer(() => ResetPopupWebView(isBrowserExit), -10)
    } else if (viewName = "settings") {
        if (isBrowserExit)
            SetTimer(() => (CloseSettings(), ResetPopupWebView(true)), -10)
        else
            SetTimer(CloseSettings, -10)
    }
}

; ============================================================
;  پنجره پاپ‌آپ هاور (WebView2 گرم و فوری)
; ============================================================
EnsurePopupWebView() {
    global PopupGui, PopupCtrl, PopupCore, PopupInitializing
    if IsObject(PopupCore) || PopupInitializing
        return
    PopupInitializing := true

    if !IsObject(PopupGui) {
        g := Gui("-Caption +AlwaysOnTop +ToolWindow +E0x08000000")
        g.BackColor := LTrim(GetActiveBaseBgHex(), "#")
        g.MarginX := 0
        g.MarginY := 0
        g.Show("Hide w" PopupLogicalW " h" PopupLogicalH)
        ApplyModernFrame(g.Hwnd, true)
        PopupGui := g
    }

    EnsureWvEnv((env) => env.CreateCoreWebView2ControllerAsync(PopupGui.Hwnd).then(
        OnPopupCtrlReady,
        (err) => (PopupInitializing := false)
    ))
}

OnPopupCtrlReady(ctrl) {
    global PopupCtrl, PopupCore, PopupGui, PopupInitializing
    PopupCtrl := ctrl
    PopupCore := ctrl.CoreWebView2
    PopupInitializing := false

    try ctrl.BoundsMode := WebView2.BOUNDS_MODE.USE_RAW_PIXELS
    try ctrl.ShouldDetectMonitorScaleChanges := true
    try ctrl.add_RasterizationScaleChanged((sender, args) => (
        PopupVisible ? PositionAndResizePopup(LastPopupAnchor.mx, LastPopupAnchor.my, LastPopupAnchor.hwnd, LastPopupAnchor.uid, true) : 0
    ))
    ConfigureCoreWebView(PopupCore, ctrl, "popup")
    SafeFillCtrl(ctrl, PopupGui.Hwnd)
    try ctrl.IsVisible := false
    try PopupCore.MemoryUsageTargetLevel := WebView2.MEMORY_USAGE_TARGET_LEVEL.LOW
}

; ============================================================
;  پنجره تنظیمات (WebView2 ساخته شده هنگام نیاز)
; ============================================================
OpenSettings(tab := "theme") {
    global SettingsGui, SettingsCtrl, SettingsCore, SettingsReady, SettingsVisible, SettingsTab
    CancelPendingHover()
    HideHoverPopup()
    SettingsTab := tab

    if (SettingsVisible && IsObject(SettingsGui)) {
        if (IsObject(SettingsCtrl) && !IsCtrlAlive(SettingsCtrl)) {
            CloseSettings()
        } else {
            SettingsGui.Show()
            WinActivate(SettingsGui.Hwnd)
            if (SettingsReady)
                SendToWeb(SettingsCore, Map("type", "setTab", "payload", Map("tab", tab)))
            return
        }
    }

    if !IsObject(SettingsGui) {
        g := Gui("-Caption +ToolWindow")
        g.BackColor := LTrim(GetActiveBaseBgHex(), "#")
        g.MarginX := 0
        g.MarginY := 0
        g.OnEvent("Close",  (*) => CloseSettings())
        g.OnEvent("Escape", (*) => CloseSettings())

        dpi := GetWindowDpi(g.Hwnd)
        sw := Round(640 * dpi / 96.0)
        sh := Round(540 * dpi / 96.0)
        g.Show("Hide w" sw " h" sh)
        ; Re-scale in case DPI updated after show
        dpi := GetWindowDpi(g.Hwnd)
        sw := Round(640 * dpi / 96.0)
        sh := Round(540 * dpi / 96.0)
        CenterWindowOnMouseMonitor(g.Hwnd, sw, sh)
        ApplyModernFrame(g.Hwnd)
        SettingsGui := g
    }

    SettingsVisible := true
    SettingsReady   := false

    EnsureWvEnv((env) => env.CreateCoreWebView2ControllerAsync(SettingsGui.Hwnd).then(
        OnSettingsCtrlReady,
        (err) => HandleSettingsCtrlFailed(err)
    ))
}

HandleSettingsCtrlFailed(err, retried := false) {
    global SettingsGui, SettingsVisible, WvEnv
    if (!retried && SettingsVisible && IsObject(SettingsGui)) {
        WvEnv := 0
        EnsureWvEnv((env) => env.CreateCoreWebView2ControllerAsync(SettingsGui.Hwnd).then(
            OnSettingsCtrlReady,
            (err2) => HandleSettingsCtrlFailed(err2, true)
        ))
        return
    }
    CloseSettings()
    MsgBox("باز کردن پنجره تنظیمات ناموفق بود:`n" err.Message, "تقویم شمسی", "Icon!")
}

OnSettingsCtrlReady(ctrl) {
    global SettingsCtrl, SettingsCore, SettingsGui, SettingsVisible
    if (!SettingsVisible || !IsObject(SettingsGui)) {
        try ctrl.Close()
        return
    }
    SettingsCtrl := ctrl
    SettingsCore := ctrl.CoreWebView2

    try ctrl.BoundsMode := WebView2.BOUNDS_MODE.USE_RAW_PIXELS
    try ctrl.ShouldDetectMonitorScaleChanges := true
    try ctrl.add_RasterizationScaleChanged((sender, args) => ResizeSettingsToLogical(640, 540))
    ConfigureCoreWebView(SettingsCore, ctrl, "settings")
    ResizeSettingsToLogical(640, 540)
    try ctrl.IsVisible := true
    SettingsGui.Show()
    try DllCall("user32\SetForegroundWindow", "Ptr", SettingsGui.Hwnd)
    try WinActivate(SettingsGui.Hwnd)
}

ResizeSettingsToLogical(logicalW, logicalH) {
    global SettingsGui, SettingsCtrl
    if !IsObject(SettingsGui)
        return
    scale := GetWebScale(SettingsCtrl, 0)
    sw := Ceil(logicalW * scale)
    sh := Ceil(logicalH * scale)
    CenterWindowOnMouseMonitor(SettingsGui.Hwnd, sw, sh)
    SafeFillCtrl(SettingsCtrl, SettingsGui.Hwnd)
}

CloseSettings() {
    global SettingsGui, SettingsCtrl, SettingsCore, SettingsReady, SettingsVisible
    SettingsVisible := false
    SettingsReady   := false
    if IsObject(SettingsCtrl) {
        try SettingsCtrl.Close()
        SettingsCtrl := 0
    }
    SettingsCore := 0
    if IsObject(SettingsGui) {
        try SettingsGui.Destroy()
        SettingsGui := ""
    }
}

; ============================================================
;  پل ارتباطی JSON بین WebView2 و AutoHotkey
; ============================================================
SendToWeb(core, payload) {
    if !IsObject(core)
        return
    try {
        jsonStr := JSON.stringify(payload, 0)
        core.PostWebMessageAsJson(jsonStr)
    }
}

SendToastToAll(text, variant := "ok") {
    msg := Map("type", "toast", "payload", Map("text", text, "variant", variant))
    if (PopupReady)
        SendToWeb(PopupCore, msg)
    if (SettingsReady)
        SendToWeb(SettingsCore, msg)
}

PushFullState(targetView) {
    core := (targetView = "popup") ? PopupCore : SettingsCore
    if !IsObject(core)
        return
    SendToWeb(core, Map("type", "state", "payload", BuildFullStatePayload(targetView)))
}

PushEventsUpdate() {
    payload := Map(
        "type", "eventsUpdated",
        "payload", Map(
            "events", BuildEventsPayload(),
            "onlineStatus", BuildOnlineStatusPayload()
        )
    )
    if (PopupReady)
        SendToWeb(PopupCore, payload)
    if (SettingsReady)
        SendToWeb(SettingsCore, payload)
}

HandleWebMessage(args, viewName) {
    global PopupReady, PopupShowPending, PopupLogicalW, PopupLogicalH, PopupLastDpr, PopupInteracting
    global SettingsReady, SettingsGui, LastPopupAnchor

    raw := ""
    try raw := args.WebMessageAsJson
    if (raw = "")
        return

    try msg := JSON.parse(raw)
    catch
        return

    if !(msg is Map) || !msg.Has("type")
        return

    mType := msg["type"]

    switch mType {
        case "ready":
            if (viewName = "popup") {
                PopupReady := true
                PushFullState("popup")
                if (PopupShowPending) {
                    PopupShowPending := false
                    ShowHoverPopup(LastPopupAnchor.mx, LastPopupAnchor.my, LastPopupAnchor.hwnd, LastPopupAnchor.uid)
                }
            } else if (viewName = "settings") {
                SettingsReady := true
                PushFullState("settings")
            }

        case "resize":
            if (viewName = "popup") {
                w := msg.Has("width")  ? Integer(Ceil(msg["width"]))  : PopupLogicalW
                h := msg.Has("height") ? Integer(Ceil(msg["height"])) : PopupLogicalH
                dpr := msg.Has("dpr")  ? Float(msg["dpr"])            : PopupLastDpr
                changed := (w != PopupLogicalW || h != PopupLogicalH || Abs(dpr - PopupLastDpr) > 0.01)
                if (w >= 200 && h >= 80 && changed) {
                    PopupLogicalW := w
                    PopupLogicalH := h
                    if (dpr > 0.25)
                        PopupLastDpr := dpr
                    if (PopupVisible)
                        PositionAndResizePopup(LastPopupAnchor.mx, LastPopupAnchor.my, LastPopupAnchor.hwnd, LastPopupAnchor.uid, true)
                }
            }

        case "openSettings":
            tab := msg.Has("tab") ? String(msg["tab"]) : "theme"
            SetTimer(() => OpenSettings(tab), -10)

        case "closeSettings":
            SetTimer(CloseSettings, -10)

        case "hidePopup":
            SetTimer(HideHoverPopup, -10)

        case "popupInteraction":
            PopupInteracting := msg.Has("active") ? !!msg["active"] : false

        case "setQuickTheme":
            if (msg.Has("patch") && msg["patch"] is Map) {
                ApplyConfigPatch(msg["patch"])
                SaveConfig()
                UpdateWindowChrome(PopupGui, PopupCtrl)
                UpdateWindowChrome(SettingsGui, SettingsCtrl)
                RefreshIcon()
                if (SettingsReady)
                    PushFullState("settings")
            }

        case "saveConfig":
            if (msg.Has("config") && msg["config"] is Map) {
                ApplyConfigPatch(msg["config"])
                SaveConfig()
                UpdateWindowChrome(PopupGui, PopupCtrl)
                UpdateWindowChrome(SettingsGui, SettingsCtrl)
                RefreshAll()
                SendToastToAll("تنظیمات با موفقیت ذخیره شد.")
                SetTimer(CloseSettings, -60)
            }

        case "refreshEvents":
            SetTimer(ManualRefreshOnline, -10)

        case "openEventsFile":
            SetTimer(OpenEventsFile, -10)

        case "toggleStartup":
            SetTimer(ToggleStartup, -10)

        case "copyText":
            if (msg.Has("text"))
                A_Clipboard := String(msg["text"])

        case "startDrag":
            if (SettingsVisible && IsObject(SettingsGui)) {
                DllCall("ReleaseCapture")
                PostMessage(0x00A1, 2, 0, , SettingsGui.Hwnd) ; WM_NCLBUTTONDOWN / HTCAPTION
            }

        case "reloadApp":
            Reload()

        case "quitApp":
            ExitApp()
    }
}

ApplyConfigPatch(m) {
    global Config, ValidThemes
    if m.Has("ShowEvents")
        Config.ShowEvents := ClampInt(m["ShowEvents"], 0, 1, Config.ShowEvents)
    if m.Has("ShowPrayer")
        Config.ShowPrayer := ClampInt(m["ShowPrayer"], 0, 1, Config.ShowPrayer)
    if m.Has("ShowHijri")
        Config.ShowHijri := ClampInt(m["ShowHijri"], 0, 1, Config.ShowHijri)
    if m.Has("ShowGregorian")
        Config.ShowGregorian := ClampInt(m["ShowGregorian"], 0, 1, Config.ShowGregorian)
    if m.Has("UseOnlineEvents")
        Config.UseOnlineEvents := ClampInt(m["UseOnlineEvents"], 0, 1, Config.UseOnlineEvents)
    if m.Has("EventsApiUrl") {
        u := Trim(String(m["EventsApiUrl"]))
        if (u != "")
            Config.EventsApiUrl := u
    }
    if m.Has("HoverDelayMs")
        Config.HoverDelayMs := ClampInt(m["HoverDelayMs"], 150, 2000, Config.HoverDelayMs)
    if m.Has("CityIndex")
        Config.CityIndex := ClampInt(m["CityIndex"], 1, Cities.Length, Config.CityIndex)
    if m.Has("HijriOffset")
        Config.HijriOffset := ClampInt(m["HijriOffset"], -2, 2, Config.HijriOffset)
    if m.Has("IconStyle") {
        st := Trim(String(m["IconStyle"]))
        if (st = "badge" || st = "auto" || st = "white" || st = "black")
            Config.IconStyle := st
    }
    if m.Has("PopupTheme") {
        pt := Trim(String(m["PopupTheme"]))
        if ValidThemes.Has(pt)
            Config.PopupTheme := pt
    }
    if m.Has("SyncWinScheme")
        Config.SyncWinScheme := ClampInt(m["SyncWinScheme"], 0, 1, Config.SyncWinScheme)
    if m.Has("SyncWinAccent")
        Config.SyncWinAccent := ClampInt(m["SyncWinAccent"], 0, 1, Config.SyncWinAccent)
    if m.Has("ColorScheme") {
        cs := Trim(String(m["ColorScheme"]))
        Config.ColorScheme := (cs = "light") ? "light" : "dark"
    }
    if m.Has("CustomAccent") {
        ca := Trim(String(m["CustomAccent"]))
        if RegExMatch(ca, "^#[0-9a-fA-F]{6}$")
            Config.CustomAccent := ca
    }
}

; ============================================================
;  ساخت Payload های JSON برای رابط کاربری
; ============================================================
BuildFullStatePayload(viewName) {
    gy := Integer(A_YYYY), gm := Integer(A_MM), gd := Integer(A_DD)
    wd := Integer(A_WDay)
    shamsi := GregorianToJalali(gy, gm, gd)
    hijri  := GregorianToHijri(gy, gm, gd, Config.HijriOffset)
    city   := Cities[Config.CityIndex]
    pt     := CalcPrayerTimesRaw(gy, gm, gd, city.lat, city.lon, city.tz)

    cityList := []
    for idx, c in Cities {
        cityList.Push(Map("index", idx, "name", c.name, "lat", c.lat, "lon", c.lon, "tz", c.tz))
    }

    return Map(
        "view",              viewName,
        "initialTab",        SettingsTab,
        "appVersion",        AppVersion,
        "nowMinutes",        Integer(A_Hour) * 60 + Integer(A_Min),
        "startupEnabled",    FileExist(StartupLnk) ? JSON.true : JSON.false,
        "customEventsCount", CustomEventsCount,
        "config", Map(
            "ShowEvents",      Config.ShowEvents,
            "ShowPrayer",      Config.ShowPrayer,
            "ShowHijri",       Config.ShowHijri,
            "ShowGregorian",   Config.ShowGregorian,
            "UseOnlineEvents", Config.UseOnlineEvents,
            "EventsApiUrl",    Config.EventsApiUrl,
            "HoverDelayMs",    Config.HoverDelayMs,
            "CityIndex",       Config.CityIndex,
            "HijriOffset",     Config.HijriOffset,
            "IconStyle",       Config.IconStyle,
            "PopupTheme",      Config.PopupTheme,
            "SyncWinScheme",   Config.SyncWinScheme,
            "SyncWinAccent",   Config.SyncWinAccent,
            "ColorScheme",     Config.ColorScheme,
            "CustomAccent",    Config.CustomAccent
        ),
        "windowsTheme", BuildWindowsThemePayload(),
        "calendar", Map(
            "gy", gy, "gm", gm, "gd", gd, "wd", wd,
            "isFriday", (wd = 6) ? JSON.true : JSON.false,
            "shamsi", Map(
                "year",        shamsi.year,
                "month",       shamsi.month,
                "day",         shamsi.day,
                "monthName",   FaMonths[shamsi.month],
                "weekdayName", FaWeek[wd]
            ),
            "hijri", Map(
                "year",      hijri.year,
                "month",     hijri.month,
                "day",       hijri.day,
                "monthName", HMonths[hijri.month]
            ),
            "gregorian", Map(
                "year",        gy,
                "month",       gm,
                "day",         gd,
                "monthName",   GMonths[gm],
                "weekdayName", GWeek[wd]
            )
        ),
        "prayer", Map(
            "cityName",  city.name,
            "cityIndex", Config.CityIndex,
            "fajr",      pt.fajr,
            "sunrise",   pt.sunrise,
            "dhuhr",     pt.dhuhr,
            "sunset",    pt.sunset,
            "maghrib",   pt.maghrib,
            "midnight",  pt.midnight
        ),
        "events",       BuildEventsPayload(),
        "eventCatalog", BuildEventCatalogPayload(),
        "onlineStatus", BuildOnlineStatusPayload(),
        "cities",       cityList
    )
}

BuildEventCatalogPayload() {
    global BuiltInEventsMap, CustomEventsMap
    return Map(
        "builtin", SerializeEventMap(BuiltInEventsMap),
        "custom",  SerializeEventMap(CustomEventsMap)
    )
}

SerializeEventMap(srcMap) {
    out := Map()
    for k, arr in srcMap {
        items := []
        for desc in arr {
            isHol := InStr(desc, "تعطیل") ? JSON.true : JSON.false
            items.Push(Map("text", desc, "isHoliday", isHol))
        }
        out[k] := items
    }
    return out
}

BuildWindowsThemePayload() {
    raw := ReadWindowsThemeRaw()
    return Map(
        "appsUseLightTheme",    raw.appsLight    ? JSON.true : JSON.false,
        "systemUsesLightTheme", raw.sysLight     ? JSON.true : JSON.false,
        "transparencyEnabled",  raw.transparency ? JSON.true : JSON.false,
        "accentColor",          raw.accent,
        "accentPalette",        raw.palette
    )
}

BuildEventsPayload() {
    gy := Integer(A_YYYY), gm := Integer(A_MM), gd := Integer(A_DD)
    shamsi := GregorianToJalali(gy, gm, gd)
    hijri  := GregorianToHijri(gy, gm, gd, Config.HijriOffset)
    rawList := GetDayEvents(shamsi, hijri, gy, gm, gd)
    out := []
    for item in rawList {
        isHol := InStr(item, "تعطیل") ? JSON.true : JSON.false
        out.Push(Map("text", item, "isHoliday", isHol))
    }
    return out
}

BuildOnlineStatusPayload() {
    curKey := TodayJalaliKey()
    src := (Config.UseOnlineEvents && OnlineEventsOk && OnlineEventsKey = curKey && OnlineEvents.Length > 0) ? "online" : "builtin"
    return Map(
        "ok",        OnlineEventsOk ? JSON.true : JSON.false,
        "source",    src,
        "key",       OnlineEventsKey,
        "lastError", OnlineLastError,
        "fetching",  OnlineFetching ? JSON.true : JSON.false
    )
}

; ============================================================
;  مدیریت هاور هوشمند روی آیکون سینی سیستم
; ============================================================
TrayNotifyHandler(wParam, lParam, msg, hwnd) {
    global PopupVisible, HoverPending, PendingX, PendingY, PendingHwnd, PendingUid, SettingsVisible, LastActiveZoneTick

    if (lParam = 0x201 || lParam = 0x202 || lParam = 0x204 || lParam = 0x205 || lParam = 0x207 || lParam = 0x208) {
        CancelPendingHover()
        HideHoverPopup()
        return
    }
    if (lParam = 0x203) { ; Double-click
        CancelPendingHover()
        HideHoverPopup()
        SetTimer(() => OpenSettings("theme"), -10)
        return 0
    }
    if (lParam = 0x200) { ; WM_MOUSEMOVE
        if (SettingsVisible)
            return
        if (GetKeyState("LButton", "P") || GetKeyState("RButton", "P") || GetKeyState("MButton", "P")) {
            CancelPendingHover()
            HideHoverPopup()
            return
        }
        CoordMode("Mouse", "Screen")
        MouseGetPos(&mx, &my)
        PendingHwnd := hwnd
        PendingUid  := wParam
        if (PopupVisible) {
            LastActiveZoneTick := A_TickCount
            return
        }
        if (!HoverPending || Abs(mx - PendingX) > 14 || Abs(my - PendingY) > 14) {
            PendingX := mx
            PendingY := my
            HoverPending := true
            SetTimer(TryShowHover, -Config.HoverDelayMs)
            SetTimer(MonitorPendingHover, 60)
        }
    }
}

CancelPendingHover() {
    global HoverPending
    HoverPending := false
    SetTimer(TryShowHover, 0)
    SetTimer(MonitorPendingHover, 0)
}

MonitorPendingHover() {
    global HoverPending, PopupVisible, PendingX, PendingY, PendingHwnd, PendingUid
    if (!HoverPending || PopupVisible) {
        SetTimer(MonitorPendingHover, 0)
        return
    }
    if (GetKeyState("LButton", "P") || GetKeyState("RButton", "P") || GetKeyState("MButton", "P")) {
        CancelPendingHover()
        return
    }
    CoordMode("Mouse", "Screen")
    MouseGetPos(&cx, &cy)
    rc := GetTrayIconRect(PendingHwnd, PendingUid, PendingX, PendingY)
    if (rc.ok) {
        if (cx < rc.left - 8 || cx > rc.right + 8 || cy < rc.top - 8 || cy > rc.bottom + 8)
            CancelPendingHover()
    } else if (Abs(cx - PendingX) > 20 || Abs(cy - PendingY) > 20) {
        CancelPendingHover()
    }
}

TryShowHover() {
    global HoverPending, PopupVisible, PendingX, PendingY, PendingHwnd, PendingUid, SettingsVisible
    if (!HoverPending || PopupVisible || SettingsVisible)
        return
    CancelPendingHover()
    if (GetKeyState("LButton", "P") || GetKeyState("RButton", "P") || GetKeyState("MButton", "P"))
        return
    CoordMode("Mouse", "Screen")
    MouseGetPos(&cx, &cy)
    rc := GetTrayIconRect(PendingHwnd, PendingUid, PendingX, PendingY)
    if (rc.ok) {
        if (cx < rc.left - 8 || cx > rc.right + 8 || cy < rc.top - 8 || cy > rc.bottom + 8)
            return
    } else if (Abs(cx - PendingX) > 20 || Abs(cy - PendingY) > 20) {
        return
    }
    ShowHoverPopup(cx, cy, PendingHwnd, PendingUid)
}

ShowPopupNearTray() {
    monIdx := MonitorGetPrimary()
    MonitorGetWorkArea(monIdx, &wL, &wT, &wR, &wB)
    ShowHoverPopup(wR - 180, wB, 0, 0)
}

ShowHoverPopup(mx, my, trayHwnd, trayUid) {
    global PopupGui, PopupCtrl, PopupCore, PopupReady, PopupShowPending, PopupVisible
    global LastPopupAnchor, LastActiveZoneTick, PopupShowToken, PopupInteracting

    LastPopupAnchor := { mx: mx, my: my, hwnd: trayHwnd, uid: trayUid }
    if (IsObject(PopupCtrl) && !IsCtrlAlive(PopupCtrl))
        ResetPopupWebView(true)
    EnsurePopupWebView()

    if (!PopupReady || !IsObject(PopupCore) || !IsObject(PopupCtrl)) {
        PopupShowPending := true
        return
    }

    ; Refresh Windows theme signature on show just in case we missed a broadcast
    ApplyLiveWindowsTheme()
    UpdateWindowChrome(PopupGui, PopupCtrl)

    PopupShowToken += 1
    PushFullState("popup")
    SendToWeb(PopupCore, Map(
        "type", "popupShown",
        "payload", Map(
            "nowMinutes", Integer(A_Hour) * 60 + Integer(A_Min),
            "showToken",  PopupShowToken
        )
    ))

    PopupInteracting := false
    try PopupCore.MemoryUsageTargetLevel := WebView2.MEMORY_USAGE_TARGET_LEVEL.NORMAL
    PositionAndResizePopup(mx, my, trayHwnd, trayUid, false)
    DllCall("user32\ShowWindow", "Ptr", PopupGui.Hwnd, "Int", 4) ; SW_SHOWNOACTIVATE
    try {
        PopupCtrl.IsVisible := true
    } catch {
        ResetPopupWebView(true)
        PopupShowPending := true
        EnsurePopupWebView()
        return
    }
    PopupVisible := true
    LastActiveZoneTick := A_TickCount
    SetTimer(CheckHoverLeave, 80)
}

PositionAndResizePopup(mx, my, trayHwnd, trayUid, onlyReposition := false) {
    global PopupGui, PopupCtrl, PopupLogicalW, PopupLogicalH, PopupRect, IconRect
    if !IsObject(PopupGui)
        return

    monIdx := GetMonitorAt(mx, my)
    MonitorGet(monIdx, &mL, &mT, &mR, &mB)
    MonitorGetWorkArea(monIdx, &wL, &wT, &wR, &wB)

    scale := GetWebScale(PopupCtrl, monIdx)
    pw := Ceil(PopupLogicalW * scale)
    ph := Ceil(PopupLogicalH * scale)

    if (trayHwnd != 0)
        icon := GetTrayIconRect(trayHwnd, trayUid, mx, my)
    else
        icon := { ok: false, left: mx - 12, top: wB, right: mx + 12, bottom: mB }

    anchorTop := icon.top
    anchorBot := icon.bottom
    if (icon.bottom >= wB + 10 && icon.top >= wB - 4)
        anchorTop := Min(icon.top, wB)
    else if (icon.top <= wT + 4 && icon.bottom <= wT + 20)
        anchorBot := Max(icon.bottom, wT)

    gap := Round(8 * scale)
    px := ((icon.left + icon.right) // 2) - (pw // 2)
    if (px < mL + 8)
        px := mL + 8
    if (px + pw > mR - 8)
        px := mR - pw - 8

    py := anchorTop - ph - gap
    if (py < mT + 8)
        py := anchorBot + gap

    ; SWP_NOACTIVATE (0x0010) | SWP_SHOWWINDOW (0x0040)
    DllCall("SetWindowPos", "Ptr", PopupGui.Hwnd, "Ptr", -1, "Int", px, "Int", py, "Int", pw, "Int", ph, "UInt", 0x0050)
    ApplyRoundedRegion(PopupGui.Hwnd, pw, ph, Round(16 * scale))
    SafeFillCtrl(PopupCtrl, PopupGui.Hwnd)

    IconRect  := icon
    PopupRect := { left: px, top: py, right: px + pw, bottom: py + ph }
}

GetWebScale(ctrl, fallbackMonIdx := 0) {
    global PopupLastDpr
    if IsObject(ctrl) {
        try {
            rs := ctrl.RasterizationScale
            zf := 1.0
            try zf := ctrl.ZoomFactor
            if (rs > 0.25)
                return rs * (zf > 0.25 ? zf : 1.0)
        }
    }
    if (PopupLastDpr > 0.25)
        return PopupLastDpr
    if (fallbackMonIdx)
        return GetMonitorDpi(fallbackMonIdx) / 96.0
    return A_ScreenDPI / 96.0
}

CheckHoverLeave() {
    global PopupVisible, PopupGui, PopupInteracting, LastActiveZoneTick, PopupRect, IconRect
    if (!PopupVisible || !IsObject(PopupGui)) {
        SetTimer(CheckHoverLeave, 0)
        return
    }
    if (PopupInteracting) {
        LastActiveZoneTick := A_TickCount
        return
    }

    CoordMode("Mouse", "Screen")
    MouseGetPos(&cx, &cy)

    inPopup := (cx >= PopupRect.left - 4 && cx <= PopupRect.right + 4
             && cy >= PopupRect.top - 4 && cy <= PopupRect.bottom + 4)
    inIcon  := (cx >= IconRect.left - 6 && cx <= IconRect.right + 6
             && cy >= IconRect.top - 6 && cy <= IconRect.bottom + 6)

    inBridge := false
    if (PopupRect.bottom <= IconRect.top) {
        inBridge := (cy >= PopupRect.bottom - 2 && cy <= IconRect.top + 2
                  && cx >= Min(PopupRect.left, IconRect.left) - 6
                  && cx <= Max(PopupRect.right, IconRect.right) + 6)
    } else if (PopupRect.top >= IconRect.bottom) {
        inBridge := (cy >= IconRect.bottom - 2 && cy <= PopupRect.top + 2
                  && cx >= Min(PopupRect.left, IconRect.left) - 6
                  && cx <= Max(PopupRect.right, IconRect.right) + 6)
    }

    if (!inPopup && (GetKeyState("LButton", "P") || GetKeyState("RButton", "P") || GetKeyState("MButton", "P"))) {
        HideHoverPopup()
        return
    }

    if (inPopup || inIcon || inBridge) {
        LastActiveZoneTick := A_TickCount
    } else if (A_TickCount - LastActiveZoneTick > 300) {
        HideHoverPopup()
    }
}

HideHoverPopup() {
    global PopupVisible, PopupShowPending, PopupInteracting, PopupCtrl, PopupCore, PopupGui
    PopupShowPending := false
    PopupVisible     := false
    PopupInteracting := false
    SetTimer(CheckHoverLeave, 0)
    if IsObject(PopupCtrl)
        try PopupCtrl.IsVisible := false
    if IsObject(PopupCore)
        try PopupCore.MemoryUsageTargetLevel := WebView2.MEMORY_USAGE_TARGET_LEVEL.LOW
    if IsObject(PopupGui)
        try PopupGui.Hide()
}

GetTrayIconRect(hwnd, uid, mx, my) {
    sz := (A_PtrSize = 8) ? 40 : 28
    nii := Buffer(sz, 0)
    NumPut("UInt", sz, nii, 0)
    NumPut("Ptr", hwnd, nii, A_PtrSize)
    NumPut("UInt", uid, nii, A_PtrSize * 2)
    rc := Buffer(16, 0)
    if (DllCall("shell32\Shell_NotifyIconGetRect", "Ptr", nii, "Ptr", rc, "Int") = 0) {
        l := NumGet(rc, 0, "Int"), t := NumGet(rc, 4, "Int")
        r := NumGet(rc, 8, "Int"), b := NumGet(rc, 12, "Int")
        if (r > l && b > t && mx >= l - 12 && mx <= r + 12 && my >= t - 12 && my <= b + 12)
            return { ok: true, left: l, top: t, right: r, bottom: b }
    }

    monIdx := GetMonitorAt(mx, my)
    MonitorGet(monIdx, &mL, &mT, &mR, &mB)
    MonitorGetWorkArea(monIdx, &wL, &wT, &wR, &wB)
    if (my >= wB)
        return { ok: false, left: mx - 12, top: wB, right: mx + 12, bottom: mB }
    if (my <= wT)
        return { ok: false, left: mx - 12, top: mT, right: mx + 12, bottom: wT }

    pt := (my << 32) | (mx & 0xFFFFFFFF)
    under := DllCall("WindowFromPoint", "Int64", pt, "Ptr")
    if (under) {
        root := DllCall("GetAncestor", "Ptr", under, "UInt", 2, "Ptr")
        if (root) {
            wrc := Buffer(16, 0)
            if DllCall("GetWindowRect", "Ptr", root, "Ptr", wrc) {
                wl := NumGet(wrc, 0, "Int"), wt := NumGet(wrc, 4, "Int")
                wr := NumGet(wrc, 8, "Int"), wb := NumGet(wrc, 12, "Int")
                if (wr - wl < 420 && wb - wt < 420)
                    return { ok: false, left: mx - 12, top: wt, right: mx + 12, bottom: wb }
            }
        }
    }
    return { ok: false, left: mx - 12, top: my - 18, right: mx + 12, bottom: my + 12 }
}

; ============================================================
;  ویرایش فایل رویدادهای سفارشی
; ============================================================
OpenEventsFile() {
    if !FileExist(EventsPath) {
        sample := "; هر خط یک رویداد سفارشی با فرمت زیر:`n"
            . "; S:ماه/روز=توضیح   (شمسی، مثال: S:09/27=سالگرد شخصی)`n"
            . "; Q:ماه/روز=توضیح   (قمری، مثال: Q:01/10=عاشورای حسینی)`n"
            . "; G:ماه/روز=توضیح   (میلادی، مثال: G:01/01=آغاز سال نو میلادی)`n`n"
        FileAppend(sample, EventsPath, "UTF-8")
    }
    Run('notepad.exe "' EventsPath '"')
}

; ============================================================
;  دریافت آنلاین رویدادها + کش UTF-16 روزانه
; ============================================================
TodayJalaliKey() {
    s := GregorianToJalali(Integer(A_YYYY), Integer(A_MM), Integer(A_DD))
    return Format("{:04}/{:02}/{:02}", s.year, s.month, s.day)
}

LoadCachedOnlineEvents() {
    global OnlineEvents, OnlineEventsKey, OnlineEventsOk
    curKey := TodayJalaliKey()
    OnlineEvents    := []
    OnlineEventsKey := curKey
    OnlineEventsOk  := false
    if !FileExist(CachePath)
        return
    try {
        status := IniRead(CachePath, curKey, "Status", "")
        if (status = "OK") {
            raw := IniRead(CachePath, curKey, "Items", "")
            if (raw != "") {
                for part in StrSplit(raw, "|||") {
                    item := Trim(part)
                    if (item != "")
                        AddUnique(OnlineEvents, item)
                }
            }
            OnlineEventsOk := true
        }
    }
}

FetchOnlineEventsIfNeeded(force := false) {
    global OnlineEvents, OnlineEventsKey, OnlineEventsOk, OnlineFetching, OnlineLastError
    if (!Config.UseOnlineEvents && !force)
        return
    s := GregorianToJalali(Integer(A_YYYY), Integer(A_MM), Integer(A_DD))
    curKey := Format("{:04}/{:02}/{:02}", s.year, s.month, s.day)
    if (!force && OnlineEventsKey = curKey && OnlineEventsOk)
        return

    OnlineFetching  := true
    OnlineLastError := ""
    PushEventsUpdate()

    url := Config.EventsApiUrl
    url := StrReplace(url, "{y}", String(s.year))
    url := StrReplace(url, "{m}", String(s.month))
    url := StrReplace(url, "{d}", String(s.day))

    try {
        req := ComObject("WinHttp.WinHttpRequest.5.1")
        req.SetTimeouts(1500, 1500, 2000, 2500)
        req.Open("GET", url, false)
        req.SetRequestHeader("User-Agent", "ShamsiTray/" AppVersion)
        req.Send()
        if (req.Status != 200) {
            OnlineLastError := "HTTP " req.Status
            OnlineFetching := false
            PushEventsUpdate()
            return
        }

        stream := ComObject("ADODB.Stream")
        stream.Type := 1
        stream.Open()
        stream.Write(req.ResponseBody)
        stream.Position := 0
        stream.Type := 2
        stream.Charset := "utf-8"
        body := stream.ReadText()
        stream.Close()

        parsed := ParseEventsFromJson(body)
        if !FileExist(CachePath)
            FileAppend("", CachePath, "UTF-16")

        joined := ""
        for idx, ev in parsed
            joined .= (idx > 1 ? "|||" : "") ev

        IniWrite("OK",   CachePath, curKey, "Status")
        IniWrite(joined, CachePath, curKey, "Items")

        OnlineEvents    := parsed
        OnlineEventsKey := curKey
        OnlineEventsOk  := true
    } catch as e {
        OnlineLastError := e.Message
    }

    OnlineFetching := false
    PushEventsUpdate()
}

ParseEventsFromJson(jsonText) {
    results := []
    try {
        data := JSON.parse(jsonText)
        if (data is Map && data.Has("events") && data["events"] is Array) {
            for ev in data["events"] {
                if (ev is Map && ev.Has("description")) {
                    desc := Trim(String(ev["description"]))
                    if (desc = "")
                        continue
                    isHol := (ev.Has("is_holiday") && ev["is_holiday"]) ? true : false
                    if (isHol && !InStr(desc, "تعطیل"))
                        desc .= " (تعطیل)"
                    AddUnique(results, desc)
                }
            }
            return results
        }
    }
    return results
}

; ============================================================
;  رسم آیکون سینی سیستم با اعداد فارسی بزرگ و دقیق (Multi-size ICO + Auto-Fit Path)
; ============================================================
RenderTrayIcon(dayNum) {
    global IconToggle
    dayStr := ToPersianDigits(dayNum)

    hGdip := DllCall("LoadLibrary", "Str", "gdiplus", "Ptr")
    if !hGdip
        return

    si := Buffer(A_PtrSize = 8 ? 24 : 16, 0)
    NumPut("UInt", 1, si, 0)
    if (DllCall("gdiplus\GdiplusStartup", "Ptr*", &pToken := 0, "Ptr", si, "Ptr", 0) != 0) {
        DllCall("FreeLibrary", "Ptr", hGdip)
        return
    }

    isBadge := (Config.IconStyle = "badge")
    bgArgb := 0x00000000
    fgColor := 0xFFFFFFFF

    if (isBadge) {
        accHex := LTrim(GetActiveAccentHex(), "#")
        ar := Integer("0x" SubStr(accHex, 1, 2))
        ag := Integer("0x" SubStr(accHex, 3, 2))
        ab := Integer("0x" SubStr(accHex, 5, 2))
        bgArgb := (0xFF << 24) | (ar << 16) | (ag << 8) | ab
        lum := (0.299 * ar + 0.587 * ag + 0.114 * ab) / 255.0
        fgColor := (lum > 0.62) ? 0xFF0F172A : 0xFFFFFFFF
    } else if (Config.IconStyle = "white") {
        fgColor := 0xFFFFFFFF
    } else if (Config.IconStyle = "black") {
        fgColor := 0xFF111827
    } else { ; auto
        fgColor := IsLightTheme("SystemUsesLightTheme") ? 0xFF111827 : 0xFFFFFFFF
    }

    pFamily := 0
    for fname in ["Segoe UI", "Tahoma", "Arial"] {
        if (DllCall("gdiplus\GdipCreateFontFamilyFromName", "WStr", fname, "Ptr", 0, "Ptr*", &pFamily) = 0)
            break
    }

    clsid := Buffer(16, 0)
    DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)

    sizes := [16, 24, 32, 48, 64]
    pngList := []
    pngPath := A_Temp "\shamsi_tray_tmp.png"

    for sz in sizes {
        pBmp := RenderDayIconBitmap(sz, dayStr, isBadge, bgArgb, fgColor, pFamily)
        if (!pBmp)
            continue
        try FileDelete(pngPath)
        saved := (DllCall("gdiplus\GdipSaveImageToFile", "Ptr", pBmp, "WStr", pngPath, "Ptr", clsid, "Ptr", 0) = 0)
        DllCall("gdiplus\GdipDisposeImage", "Ptr", pBmp)
        if (saved && FileExist(pngPath)) {
            buf := FileRead(pngPath, "RAW")
            try FileDelete(pngPath)
            if (buf.Size > 0)
                pngList.Push({ size: sz, buf: buf })
        }
    }

    if (pFamily)
        DllCall("gdiplus\GdipDeleteFontFamily", "Ptr", pFamily)

    if (pngList.Length > 0) {
        count := pngList.Length
        hdrSize := 6 + (count * 16)
        icoHdr := Buffer(hdrSize, 0)
        NumPut("UShort", 0,     icoHdr, 0)
        NumPut("UShort", 1,     icoHdr, 2)
        NumPut("UShort", count, icoHdr, 4)

        offset := hdrSize
        for idx, item in pngList {
            pos := 6 + ((idx - 1) * 16)
            dim := (item.size >= 256) ? 0 : item.size
            NumPut("UChar",  dim,           icoHdr, pos + 0)
            NumPut("UChar",  dim,           icoHdr, pos + 1)
            NumPut("UChar",  0,             icoHdr, pos + 2)
            NumPut("UChar",  0,             icoHdr, pos + 3)
            NumPut("UShort", 1,             icoHdr, pos + 4)
            NumPut("UShort", 32,            icoHdr, pos + 6)
            NumPut("UInt",   item.buf.Size, icoHdr, pos + 8)
            NumPut("UInt",   offset,        icoHdr, pos + 12)
            offset += item.buf.Size
        }

        IconToggle := !IconToggle
        icoPath := A_Temp (IconToggle ? "\shamsi_tray_a.ico" : "\shamsi_tray_b.ico")
        try {
            f := FileOpen(icoPath, "w")
            f.RawWrite(icoHdr, hdrSize)
            for item in pngList
                f.RawWrite(item.buf, item.buf.Size)
            f.Close()
            TraySetIcon(icoPath, 1, true)
        }
    }

    DllCall("gdiplus\GdiplusShutdown", "Ptr", pToken)
    DllCall("FreeLibrary", "Ptr", hGdip)
}

RenderDayIconBitmap(size, dayStr, isBadge, bgArgb, fgColor, pFamily) {
    pBmp := 0, pG := 0
    if (DllCall("gdiplus\GdipCreateBitmapFromScan0", "Int", size, "Int", size, "Int", 0, "Int", 0x26200A, "Ptr", 0, "Ptr*", &pBmp) != 0)
        return 0

    DllCall("gdiplus\GdipGetImageGraphicsContext", "Ptr", pBmp, "Ptr*", &pG)
    DllCall("gdiplus\GdipSetSmoothingMode", "Ptr", pG, "Int", 4) ; SmoothingModeAntiAlias
    DllCall("gdiplus\GdipSetPixelOffsetMode", "Ptr", pG, "Int", 2) ; PixelOffsetModeHighQuality
    DllCall("gdiplus\GdipSetTextRenderingHint", "Ptr", pG, "Int", 4)
    DllCall("gdiplus\GdipGraphicsClear", "Ptr", pG, "UInt", 0x00000000)

    if (isBadge) {
        pad := Max(0.25, size * 0.015)
        rad := Max(2.5, size * 0.21)
        DrawRoundedRect(pG, pad, pad, size - pad * 2.0, size - pad * 2.0, rad, bgArgb)
    }

    if (pFamily) {
        pPath := 0, pFormat := 0, pBrush := 0, pPen := 0, pMatrix := 0
        DllCall("gdiplus\GdipCreatePath", "Int", 0, "Ptr*", &pPath)
        DllCall("gdiplus\GdipCreateStringFormat", "Int", 0x4000, "UShort", 0, "Ptr*", &pFormat) ; StringFormatFlagsNoClip
        layoutRect := Buffer(16, 0) ; 0,0,0,0
        ; Add bold text at large reference emSize for exact vector ink-bounds measurement
        DllCall("gdiplus\GdipAddPathString", "Ptr", pPath, "WStr", dayStr, "Int", -1, "Ptr", pFamily, "Int", 1, "Float", 120.0, "Ptr", layoutRect, "Ptr", pFormat)

        bounds := Buffer(16, 0)
        if (DllCall("gdiplus\GdipGetPathWorldBounds", "Ptr", pPath, "Ptr", bounds, "Ptr", 0, "Ptr", 0) = 0) {
            bx := NumGet(bounds, 0, "Float")
            by := NumGet(bounds, 4, "Float")
            bw := NumGet(bounds, 8, "Float")
            bh := NumGet(bounds, 12, "Float")

            if (bw > 0.1 && bh > 0.1) {
                ; Fill maximum available space while preserving glyph aspect ratio
                maxW := isBadge ? (size * 0.84) : (size * 0.94)
                maxH := isBadge ? (size * 0.76) : (size * 0.92)
                ; Account slightly for crisp outline stroke thickness
                strokeW := isBadge ? (size * 0.022) : (size * 0.032)
                effW := Max(2.0, maxW - strokeW)
                effH := Max(2.0, maxH - strokeW)
                scale := Min(effW / bw, effH / bh)

                DllCall("gdiplus\GdipCreateMatrix", "Ptr*", &pMatrix)
                DllCall("gdiplus\GdipTranslateMatrix", "Ptr", pMatrix, "Float", -(bx + bw / 2.0), "Float", -(by + bh / 2.0), "Int", 1)
                DllCall("gdiplus\GdipScaleMatrix",     "Ptr", pMatrix, "Float", scale, "Float", scale, "Int", 1)
                DllCall("gdiplus\GdipTranslateMatrix", "Ptr", pMatrix, "Float", size / 2.0, "Float", size / 2.0, "Int", 1)
                DllCall("gdiplus\GdipTransformPath",   "Ptr", pPath, "Ptr", pMatrix)

                DllCall("gdiplus\GdipCreateSolidFill", "UInt", fgColor, "Ptr*", &pBrush)
                DllCall("gdiplus\GdipFillPath", "Ptr", pG, "Ptr", pBrush, "Ptr", pPath)

                ; Slight matching-color round stroke boosts readability on small 16px-24px tray icons
                if (DllCall("gdiplus\GdipCreatePen1", "UInt", fgColor, "Float", strokeW, "Int", 2, "Ptr*", &pPen) = 0) {
                    DllCall("gdiplus\GdipSetPenLineJoin", "Ptr", pPen, "Int", 2) ; LineJoinRound
                    DllCall("gdiplus\GdipDrawPath", "Ptr", pG, "Ptr", pPen, "Ptr", pPath)
                }
            }
        }

        if pPen
            DllCall("gdiplus\GdipDeletePen", "Ptr", pPen)
        if pBrush
            DllCall("gdiplus\GdipDeleteBrush", "Ptr", pBrush)
        if pMatrix
            DllCall("gdiplus\GdipDeleteMatrix", "Ptr", pMatrix)
        if pFormat
            DllCall("gdiplus\GdipDeleteStringFormat", "Ptr", pFormat)
        if pPath
            DllCall("gdiplus\GdipDeletePath", "Ptr", pPath)
    }

    DllCall("gdiplus\GdipDeleteGraphics", "Ptr", pG)
    return pBmp
}

DrawRoundedRect(pG, x, y, w, h, r, argb) {
    d := r * 2.0
    pPath := 0, pBrush := 0
    DllCall("gdiplus\GdipCreatePath", "Int", 0, "Ptr*", &pPath)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", pPath, "Float", x,         "Float", y,         "Float", d, "Float", d, "Float", 180.0, "Float", 90.0)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", pPath, "Float", x + w - d, "Float", y,         "Float", d, "Float", d, "Float", 270.0, "Float", 90.0)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", pPath, "Float", x + w - d, "Float", y + h - d, "Float", d, "Float", d, "Float", 0.0,   "Float", 90.0)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", pPath, "Float", x,         "Float", y + h - d, "Float", d, "Float", d, "Float", 90.0,  "Float", 90.0)
    DllCall("gdiplus\GdipClosePathFigure", "Ptr", pPath)
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &pBrush)
    DllCall("gdiplus\GdipFillPath", "Ptr", pG, "Ptr", pBrush, "Ptr", pPath)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", pBrush)
    DllCall("gdiplus\GdipDeletePath", "Ptr", pPath)
}

; ============================================================
;  تبدیل تقویم‌ها (کاملاً آفلاین)
; ============================================================
GregorianToJalali(gy, gm, gd) {
    static gdm := [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 := (gm > 2) ? (gy + 1) : gy
    days := 355666 + (365 * gy)
        + ((gy2 + 3) // 4)
        - ((gy2 + 99) // 100)
        + ((gy2 + 399) // 400)
        + gd + gdm[gm]
    jy := -1595 + (33 * (days // 12053))
    days := Mod(days, 12053)
    jy += 4 * (days // 1461)
    days := Mod(days, 1461)
    if (days > 365) {
        jy += (days - 1) // 365
        days := Mod(days - 1, 365)
    }
    if (days < 186) {
        jm := 1 + (days // 31)
        jd := 1 + Mod(days, 31)
    } else {
        jm := 7 + ((days - 186) // 30)
        jd := 1 + Mod(days - 186, 30)
    }
    return { year: jy, month: jm, day: jd }
}

GregorianToJDN(gy, gm, gd) {
    a := (14 - gm) // 12
    y := gy + 4800 - a
    m := gm + 12 * a - 3
    return gd + ((153 * m + 2) // 5) + 365 * y + (y // 4) - (y // 100) + (y // 400) - 32045
}

GregorianToHijri(gy, gm, gd, offset := 0) {
    jd := GregorianToJDN(gy, gm, gd) + offset
    l := jd - 1948440 + 10632
    n := (l - 1) // 10631
    l := l - 10631 * n + 354
    j := ((10985 - l) // 5316) * ((50 * l) // 17719)
       + (l // 5670) * ((43 * l) // 15238)
    l := l - ((30 - j) // 15) * ((17719 * j) // 50)
       - (j // 16) * ((15238 * j) // 43) + 29
    hm := (24 * l) // 709
    hd := l - ((709 * hm) // 24)
    hy := 30 * n + j - 30
    return { year: hy, month: hm, day: hd }
}

; ============================================================
;  محاسبه آفلاین اوقات شرعی (روش مؤسسه ژئوفیزیک دانشگاه تهران)
; ============================================================
CalcPrayerTimesRaw(gy, gm, gd, lat, lon, tz) {
    jd := GregorianToJDN(gy, gm, gd) - 0.5 - (lon / 360.0)

    HourAngle(dayJd, angleDeg, isMorning) {
        sp := SunPosition(dayJd)
        dhuhr := FixHour(12.0 - sp.eqt)
        cosH := (-Sin(D2R(angleDeg)) - Sin(D2R(lat)) * Sin(D2R(sp.decl)))
              / (Cos(D2R(lat)) * Cos(D2R(sp.decl)))
        if (cosH > 1.0)
            cosH := 1.0
        if (cosH < -1.0)
            cosH := -1.0
        H := R2D(ACos(cosH)) / 15.0
        return dhuhr + (isMorning ? -H : H)
    }

    fajr    := HourAngle(jd + 5.0/24.0,  17.7,  true)
    sunrise := HourAngle(jd + 6.0/24.0,  0.833, true)
    spNoon  := SunPosition(jd + 12.0/24.0)
    dhuhr   := FixHour(12.0 - spNoon.eqt)
    sunset  := HourAngle(jd + 18.0/24.0, 0.833, false)
    maghrib := HourAngle(jd + 18.5/24.0, 4.5,   false)

    fajr    := HourAngle(jd + fajr/24.0,    17.7,  true)
    sunrise := HourAngle(jd + sunrise/24.0, 0.833, true)
    spNoon  := SunPosition(jd + dhuhr/24.0)
    dhuhr   := FixHour(12.0 - spNoon.eqt)
    sunset  := HourAngle(jd + sunset/24.0,  0.833, false)
    maghrib := HourAngle(jd + maghrib/24.0, 4.5,   false)

    shift    := tz - (lon / 15.0)
    fajr     := FixHour(fajr + shift)
    sunrise  := FixHour(sunrise + shift)
    dhuhr    := FixHour(dhuhr + shift)
    sunset   := FixHour(sunset + shift)
    maghrib  := FixHour(maghrib + shift)
    midnight := FixHour(sunset + FixHour(fajr - sunset) / 2.0)

    return {
        fajr:     FormatTimeHM24(fajr),
        sunrise:  FormatTimeHM24(sunrise),
        dhuhr:    FormatTimeHM24(dhuhr),
        sunset:   FormatTimeHM24(sunset),
        maghrib:  FormatTimeHM24(maghrib),
        midnight: FormatTimeHM24(midnight)
    }
}

SunPosition(jd) {
    D := jd - 2451545.0
    g := FixAngle(357.529 + 0.98560028 * D)
    q := FixAngle(280.459 + 0.98564736 * D)
    L := FixAngle(q + 1.915 * Sin(D2R(g)) + 0.020 * Sin(D2R(2.0 * g)))
    e := 23.439 - 0.00000036 * D
    RA := R2D(ATan2(Cos(D2R(e)) * Sin(D2R(L)), Cos(D2R(L)))) / 15.0
    decl := R2D(ASin(Sin(D2R(e)) * Sin(D2R(L))))
    eqt := q / 15.0 - FixHour(RA)
    if (eqt > 12.0)
        eqt -= 24.0
    else if (eqt < -12.0)
        eqt += 24.0
    return { decl: decl, eqt: eqt }
}

D2R(d) => d * 0.017453292519943295
R2D(r) => r * 57.29577951308232
FixAngle(a) => a - 360.0 * Floor(a / 360.0)
FixHour(h)  => h - 24.0 * Floor(h / 24.0)

ATan2(y, x) {
    static PI := 3.141592653589793
    if (x > 0)
        return ATan(y / x)
    if (x < 0 && y >= 0)
        return ATan(y / x) + PI
    if (x < 0 && y < 0)
        return ATan(y / x) - PI
    if (x = 0 && y > 0)
        return PI / 2.0
    if (x = 0 && y < 0)
        return -PI / 2.0
    return 0.0
}

FormatTimeHM24(h) {
    totalMin := Round(FixHour(h) * 60.0)
    if (totalMin >= 1440)
        totalMin -= 1440
    return Format("{:02}:{:02}", totalMin // 60, Mod(totalMin, 60))
}

; ============================================================
;  دیتابیس داخلی مناسبت‌های رسمی + بارگذاری events.txt
; ============================================================
LoadAllEvents() {
    global BuiltInEventsMap, CustomEventsMap, CustomEventsCount
    BuiltInEventsMap  := Map()
    CustomEventsMap   := Map()
    CustomEventsCount := 0

    ; --- مناسبت‌های رسمی شمسی ---
    AddMapEvent(BuiltInEventsMap, "S:01/01", "جشن نوروز و آغاز سال نو (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:01/02", "عید نوروز (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:01/03", "عید نوروز (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:01/04", "عید نوروز (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:01/06", "روز امید، روز شادباش‌نویسی")
    AddMapEvent(BuiltInEventsMap, "S:01/10", "جشن آبان‌گاه")
    AddMapEvent(BuiltInEventsMap, "S:01/12", "روز جمهوری اسلامی (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:01/13", "جشن سیزده‌بدر (روز طبیعت) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:01/17", "جشن سروشگان")
    AddMapEvent(BuiltInEventsMap, "S:01/19", "جشن فروردینگان")
    AddMapEvent(BuiltInEventsMap, "S:01/20", "روز ملی فناوری هسته‌ای")
    AddMapEvent(BuiltInEventsMap, "S:01/23", "روز دندانپزشک")
    AddMapEvent(BuiltInEventsMap, "S:01/25", "روز بزرگداشت عطار نیشابوری")
    AddMapEvent(BuiltInEventsMap, "S:01/29", "روز ارتش جمهوری اسلامی ایران")

    AddMapEvent(BuiltInEventsMap, "S:02/01", "روز بزرگداشت سعدی")
    AddMapEvent(BuiltInEventsMap, "S:02/03", "روز بزرگداشت شیخ بهایی / روز معماری")
    AddMapEvent(BuiltInEventsMap, "S:02/09", "روز شوراها")
    AddMapEvent(BuiltInEventsMap, "S:02/10", "روز ملی خلیج فارس")
    AddMapEvent(BuiltInEventsMap, "S:02/12", "روز معلم")
    AddMapEvent(BuiltInEventsMap, "S:02/15", "روز بزرگداشت شیخ صدوق / جشن میانه بهار")
    AddMapEvent(BuiltInEventsMap, "S:02/17", "روز اسناد ملی و میراث مکتوب")
    AddMapEvent(BuiltInEventsMap, "S:02/25", "روز بزرگداشت فردوسی / روز پاسداشت زبان فارسی")
    AddMapEvent(BuiltInEventsMap, "S:02/28", "روز بزرگداشت حکیم عمر خیام")

    AddMapEvent(BuiltInEventsMap, "S:03/01", "روز بهره‌وری و بزرگداشت ملاصدرا")
    AddMapEvent(BuiltInEventsMap, "S:03/03", "فتح خرمشهر / روز مقاومت، ایثار و پیروزی")
    AddMapEvent(BuiltInEventsMap, "S:03/14", "رحلت حضرت امام خمینی (ره) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:03/15", "قیام ۱۵ خرداد (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:03/20", "روز جهانی صنایع دستی")
    AddMapEvent(BuiltInEventsMap, "S:03/25", "روز گل و گیاه")
    AddMapEvent(BuiltInEventsMap, "S:03/27", "روز جهاد کشاورزی")

    AddMapEvent(BuiltInEventsMap, "S:04/01", "روز اصناف / جشن آب‌پاشونک")
    AddMapEvent(BuiltInEventsMap, "S:04/07", "روز قوه قضائیه")
    AddMapEvent(BuiltInEventsMap, "S:04/08", "روز مبارزه با سلاح‌های شیمیایی و میکروبی")
    AddMapEvent(BuiltInEventsMap, "S:04/10", "روز صنعت و معدن")
    AddMapEvent(BuiltInEventsMap, "S:04/13", "جشن تیرگان")
    AddMapEvent(BuiltInEventsMap, "S:04/14", "روز قلم")
    AddMapEvent(BuiltInEventsMap, "S:04/22", "بزرگداشت محمدبن موسی خوارزمی / روز فناوری اطلاعات")
    AddMapEvent(BuiltInEventsMap, "S:04/25", "روز بهزیستی و تامین اجتماعی")

    AddMapEvent(BuiltInEventsMap, "S:05/06", "روز ترویج آموزش‌های فنی و حرفه‌ای")
    AddMapEvent(BuiltInEventsMap, "S:05/07", "جشن امردادگان")
    AddMapEvent(BuiltInEventsMap, "S:05/08", "روز بزرگداشت شیخ شهاب‌الدین سهروردی")
    AddMapEvent(BuiltInEventsMap, "S:05/10", "جشن چله تابستان")
    AddMapEvent(BuiltInEventsMap, "S:05/14", "صدور فرمان مشروطیت")
    AddMapEvent(BuiltInEventsMap, "S:05/17", "روز خبرنگار")
    AddMapEvent(BuiltInEventsMap, "S:05/30", "روز بزرگداشت علامه مجلسی")

    AddMapEvent(BuiltInEventsMap, "S:06/01", "روز بزرگداشت ابوعلی سینا / روز پزشک")
    AddMapEvent(BuiltInEventsMap, "S:06/02", "آغاز هفته دولت")
    AddMapEvent(BuiltInEventsMap, "S:06/04", "روز کارمند / جشن شهریورگان")
    AddMapEvent(BuiltInEventsMap, "S:06/05", "روز بزرگداشت زکریای رازی / روز داروساز")
    AddMapEvent(BuiltInEventsMap, "S:06/08", "روز مبارزه با تروریسم")
    AddMapEvent(BuiltInEventsMap, "S:06/11", "روز صنعت چاپ")
    AddMapEvent(BuiltInEventsMap, "S:06/13", "روز بزرگداشت ابوریحان بیرونی / روز تعاون")
    AddMapEvent(BuiltInEventsMap, "S:06/17", "قیام ۱۷ شهریور")
    AddMapEvent(BuiltInEventsMap, "S:06/21", "روز سینما")
    AddMapEvent(BuiltInEventsMap, "S:06/27", "روز شعر و ادب فارسی / بزرگداشت استاد شهریار")
    AddMapEvent(BuiltInEventsMap, "S:06/31", "آغاز هفته دفاع مقدس")

    AddMapEvent(BuiltInEventsMap, "S:07/01", "آغاز سال تحصیلی")
    AddMapEvent(BuiltInEventsMap, "S:07/07", "روز آتش‌نشانی و ایمنی / بزرگداشت شمس تبریزی")
    AddMapEvent(BuiltInEventsMap, "S:07/08", "روز بزرگداشت مولوی")
    AddMapEvent(BuiltInEventsMap, "S:07/13", "روز نیروی انتظامی")
    AddMapEvent(BuiltInEventsMap, "S:07/14", "روز دامپزشکی")
    AddMapEvent(BuiltInEventsMap, "S:07/16", "روز ملی کودک / جشن مهرگان")
    AddMapEvent(BuiltInEventsMap, "S:07/20", "روز بزرگداشت حافظ")
    AddMapEvent(BuiltInEventsMap, "S:07/24", "روز پیوند اولیا و مربیان")
    AddMapEvent(BuiltInEventsMap, "S:07/26", "روز تربیت بدنی و ورزش")
    AddMapEvent(BuiltInEventsMap, "S:07/29", "روز ملی صادرات")

    AddMapEvent(BuiltInEventsMap, "S:08/01", "روز آمار و برنامه‌ریزی")
    AddMapEvent(BuiltInEventsMap, "S:08/08", "روز نوجوان و بسیج دانش‌آموزی")
    AddMapEvent(BuiltInEventsMap, "S:08/10", "جشن آبانگان")
    AddMapEvent(BuiltInEventsMap, "S:08/13", "روز دانش‌آموز / روز ملی مبارزه با استکبار جهانی")
    AddMapEvent(BuiltInEventsMap, "S:08/14", "روز فرهنگ عمومی")
    AddMapEvent(BuiltInEventsMap, "S:08/15", "جشن میانه پاییز")
    AddMapEvent(BuiltInEventsMap, "S:08/18", "روز ملی کیفیت")
    AddMapEvent(BuiltInEventsMap, "S:08/24", "روز کتاب و کتابخوانی / بزرگداشت علامه طباطبایی")

    AddMapEvent(BuiltInEventsMap, "S:09/01", "آذر جشن")
    AddMapEvent(BuiltInEventsMap, "S:09/05", "روز بسیج مستضعفان")
    AddMapEvent(BuiltInEventsMap, "S:09/07", "روز نیروی دریایی")
    AddMapEvent(BuiltInEventsMap, "S:09/09", "جشن آذرگان")
    AddMapEvent(BuiltInEventsMap, "S:09/10", "روز مجلس (شهادت آیت‌الله مدرس)")
    AddMapEvent(BuiltInEventsMap, "S:09/13", "روز بیمه")
    AddMapEvent(BuiltInEventsMap, "S:09/15", "روز حسابدار")
    AddMapEvent(BuiltInEventsMap, "S:09/16", "روز دانشجو")
    AddMapEvent(BuiltInEventsMap, "S:09/25", "روز پژوهش")
    AddMapEvent(BuiltInEventsMap, "S:09/26", "روز حمل و نقل و رانندگان")
    AddMapEvent(BuiltInEventsMap, "S:09/27", "روز وحدت حوزه و دانشگاه")
    AddMapEvent(BuiltInEventsMap, "S:09/27", "روز جهان عاری از خشونت و افراطی‌گری")
    AddMapEvent(BuiltInEventsMap, "S:09/30", "شب یلدا (جشن چله)")

    AddMapEvent(BuiltInEventsMap, "S:10/05", "روز ایمنی در برابر زلزله")
    AddMapEvent(BuiltInEventsMap, "S:10/13", "سالروز شهادت سردار قاسم سلیمانی / روز جهانی مقاومت")
    AddMapEvent(BuiltInEventsMap, "S:10/15", "جشن دی به مهر")
    AddMapEvent(BuiltInEventsMap, "S:10/20", "سالروز شهادت امیرکبیر")

    AddMapEvent(BuiltInEventsMap, "S:11/10", "جشن سده")
    AddMapEvent(BuiltInEventsMap, "S:11/12", "بازگشت امام خمینی (ره) به ایران / آغاز دهه فجر")
    AddMapEvent(BuiltInEventsMap, "S:11/15", "جشن میانه زمستان")
    AddMapEvent(BuiltInEventsMap, "S:11/19", "روز نیروی هوایی")
    AddMapEvent(BuiltInEventsMap, "S:11/22", "پیروزی انقلاب اسلامی (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "S:11/29", "جشن سپندارمذگان (روز عشق ایرانی)")

    AddMapEvent(BuiltInEventsMap, "S:12/05", "روز بزرگداشت خواجه نصیرالدین طوسی / روز مهندس")
    AddMapEvent(BuiltInEventsMap, "S:12/08", "روز امور تربیتی و تربیت اسلامی")
    AddMapEvent(BuiltInEventsMap, "S:12/14", "روز احسان و نیکوکاری")
    AddMapEvent(BuiltInEventsMap, "S:12/15", "روز درختکاری")
    AddMapEvent(BuiltInEventsMap, "S:12/18", "روز بزرگداشت سیدجمال‌الدین اسدآبادی")
    AddMapEvent(BuiltInEventsMap, "S:12/20", "روز راهیان نور")
    AddMapEvent(BuiltInEventsMap, "S:12/25", "روز بزرگداشت پروین اعتصامی")
    AddMapEvent(BuiltInEventsMap, "S:12/29", "روز ملی شدن صنعت نفت (تعطیل)")

    ; --- مناسبت‌های رسمی قمری ---
    AddMapEvent(BuiltInEventsMap, "Q:01/01", "آغاز سال نو هجری قمری")
    AddMapEvent(BuiltInEventsMap, "Q:01/09", "تاسوعای حسینی (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:01/10", "عاشورای حسینی (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:01/25", "شهادت امام سجاد (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:02/07", "ولادت امام موسی کاظم (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:02/20", "اربعین حسینی (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:02/28", "رحلت پیامبر اکرم (ص) و شهادت امام حسن (ع) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:02/30", "شهادت امام رضا (ع) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:03/08", "شهادت امام حسن عسکری (ع) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:03/09", "آغاز امامت حضرت ولی‌عصر (عج)")
    AddMapEvent(BuiltInEventsMap, "Q:03/17", "میلاد پیامبر اکرم (ص) و امام صادق (ع) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:04/08", "ولادت امام حسن عسکری (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:04/10", "وفات حضرت معصومه (س)")
    AddMapEvent(BuiltInEventsMap, "Q:05/05", "ولادت حضرت زینب (س) و روز پرستار")
    AddMapEvent(BuiltInEventsMap, "Q:06/03", "شهادت حضرت فاطمه زهرا (س) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:06/20", "ولادت حضرت فاطمه زهرا (س) و روز مادر")
    AddMapEvent(BuiltInEventsMap, "Q:07/01", "ولادت امام محمد باقر (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:07/03", "شهادت امام علی‌النقی (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:07/10", "ولادت امام محمد تقی (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:07/13", "ولادت حضرت علی (ع) و روز پدر (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:07/15", "وفات حضرت زینب (س)")
    AddMapEvent(BuiltInEventsMap, "Q:07/25", "شهادت امام موسی کاظم (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:07/27", "عید مبعث پیامبر اکرم (ص) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:08/03", "ولادت امام حسین (ع) و روز پاسدار")
    AddMapEvent(BuiltInEventsMap, "Q:08/04", "ولادت حضرت ابوالفضل العباس (ع) و روز جانباز")
    AddMapEvent(BuiltInEventsMap, "Q:08/05", "ولادت امام سجاد (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:08/11", "ولادت حضرت علی‌اکبر (ع) و روز جوان")
    AddMapEvent(BuiltInEventsMap, "Q:08/15", "نیمه شعبان و ولادت حضرت مهدی (عج) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:09/15", "ولادت امام حسن مجتبی (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:09/18", "شب قدر")
    AddMapEvent(BuiltInEventsMap, "Q:09/19", "ضربت خوردن حضرت علی (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:09/20", "شب قدر")
    AddMapEvent(BuiltInEventsMap, "Q:09/21", "شهادت حضرت علی (ع) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:09/22", "شب قدر")
    AddMapEvent(BuiltInEventsMap, "Q:10/01", "عید سعید فطر (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:10/02", "تعطیلات عید سعید فطر (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:10/25", "شهادت امام جعفر صادق (ع) (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:11/01", "ولادت حضرت معصومه (س) و روز دختر")
    AddMapEvent(BuiltInEventsMap, "Q:11/11", "ولادت امام رضا (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:11/30", "شهادت امام محمد تقی (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:12/01", "سالروز ازدواج حضرت علی (ع) و حضرت فاطمه (س)")
    AddMapEvent(BuiltInEventsMap, "Q:12/07", "شهادت امام محمد باقر (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:12/09", "روز عرفه")
    AddMapEvent(BuiltInEventsMap, "Q:12/10", "عید سعید قربان (تعطیل)")
    AddMapEvent(BuiltInEventsMap, "Q:12/15", "ولادت امام علی‌النقی (ع)")
    AddMapEvent(BuiltInEventsMap, "Q:12/18", "عید سعید غدیر خم (تعطیل)")

    ; --- مناسبت‌های جهانی (میلادی) ---
    AddMapEvent(BuiltInEventsMap, "G:01/01", "آغاز سال نو میلادی")
    AddMapEvent(BuiltInEventsMap, "G:02/21", "روز جهانی زبان مادری")
    AddMapEvent(BuiltInEventsMap, "G:03/08", "روز جهانی زنان")
    AddMapEvent(BuiltInEventsMap, "G:03/21", "روز جهانی جنگل‌ها / روز جهانی شعر")
    AddMapEvent(BuiltInEventsMap, "G:03/22", "روز جهانی آب")
    AddMapEvent(BuiltInEventsMap, "G:04/07", "روز جهانی بهداشت")
    AddMapEvent(BuiltInEventsMap, "G:04/22", "روز جهانی زمین پاک")
    AddMapEvent(BuiltInEventsMap, "G:05/01", "روز جهانی کارگر")
    AddMapEvent(BuiltInEventsMap, "G:05/08", "روز جهانی صلیب سرخ و هلال احمر")
    AddMapEvent(BuiltInEventsMap, "G:06/05", "روز جهانی محیط زیست")
    AddMapEvent(BuiltInEventsMap, "G:08/12", "روز جهانی جوانان")
    AddMapEvent(BuiltInEventsMap, "G:09/21", "روز جهانی صلح")
    AddMapEvent(BuiltInEventsMap, "G:09/27", "روز جهانی گردشگری")
    AddMapEvent(BuiltInEventsMap, "G:10/01", "روز جهانی سالمندان")
    AddMapEvent(BuiltInEventsMap, "G:10/05", "روز جهانی معلم")
    AddMapEvent(BuiltInEventsMap, "G:10/16", "روز جهانی غذا")
    AddMapEvent(BuiltInEventsMap, "G:11/14", "روز جهانی دیابت")
    AddMapEvent(BuiltInEventsMap, "G:11/20", "روز جهانی کودک")
    AddMapEvent(BuiltInEventsMap, "G:12/01", "روز جهانی ایدز")
    AddMapEvent(BuiltInEventsMap, "G:12/03", "روز جهانی افراد دارای معلولیت")
    AddMapEvent(BuiltInEventsMap, "G:12/10", "روز جهانی حقوق بشر")
    AddMapEvent(BuiltInEventsMap, "G:12/18", "روز جهانی مهاجران / روز جهانی زبان عربی")
    AddMapEvent(BuiltInEventsMap, "G:12/25", "زادروز حضرت عیسی مسیح (ع) / کریسمس")

    ; --- رویدادهای سفارشی کاربر ---
    if FileExist(EventsPath) {
        try {
            content := FileRead(EventsPath, "UTF-8")
            for rawLine in StrSplit(content, "`n", "`r") {
                line := Trim(rawLine)
                if (line = "" || SubStr(line, 1, 1) = ";")
                    continue
                eqPos := InStr(line, "=")
                if (eqPos < 6)
                    continue
                rawKey := Trim(SubStr(line, 1, eqPos - 1))
                desc   := Trim(SubStr(line, eqPos + 1))
                if (desc != "" && RegExMatch(rawKey, "^([SQG]):(\d{1,2})/(\d{1,2})$", &m)) {
                    normKey := m[1] ":" Format("{:02}/{:02}", Integer(m[2]), Integer(m[3]))
                    AddMapEvent(CustomEventsMap, normKey, desc)
                    CustomEventsCount += 1
                }
            }
        }
    }
}

AddMapEvent(targetMap, key, desc) {
    if !targetMap.Has(key)
        targetMap[key] := []
    AddUnique(targetMap[key], desc)
}

AddUnique(arr, val) {
    for existing in arr {
        if (existing = val)
            return
    }
    arr.Push(val)
}

GetDayEvents(shamsi, hijri, gy, gm, gd) {
    list := []
    curKey := Format("{:04}/{:02}/{:02}", shamsi.year, shamsi.month, shamsi.day)

    if (Config.UseOnlineEvents && OnlineEventsOk && OnlineEventsKey = curKey && OnlineEvents.Length > 0) {
        for item in OnlineEvents
            AddUnique(list, item)
    } else {
        for k in [
            "S:" Format("{:02}/{:02}", shamsi.month, shamsi.day),
            "Q:" Format("{:02}/{:02}", hijri.month,  hijri.day),
            "G:" Format("{:02}/{:02}", gm,           gd)
        ] {
            if BuiltInEventsMap.Has(k) {
                for item in BuiltInEventsMap[k]
                    AddUnique(list, item)
            }
        }
    }

    for k in [
        "S:" Format("{:02}/{:02}", shamsi.month, shamsi.day),
        "Q:" Format("{:02}/{:02}", hijri.month,  hijri.day),
        "G:" Format("{:02}/{:02}", gm,           gd)
    ] {
        if CustomEventsMap.Has(k) {
            for item in CustomEventsMap[k]
                AddUnique(list, item)
        }
    }
    return list
}

; ============================================================
;  توابع کمکی پنجره، DPI و تم
; ============================================================
ToPersianDigits(val) {
    static en := ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]
    static fa := ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"]
    s := String(val)
    Loop 10
        s := StrReplace(s, en[A_Index], fa[A_Index])
    return s
}

IsLightTheme(valName := "AppsUseLightTheme") {
    try {
        return RegRead("HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", valName) = 1
    }
    return true
}

UpdateWindowChrome(g, ctrl) {
    global PopupGui
    if !IsObject(g)
        return
    bgHex := GetActiveBaseBgHex()
    try g.BackColor := LTrim(bgHex, "#")
    if IsObject(ctrl) {
        try ctrl.DefaultBackgroundColor := ColorToWv2(bgHex, 255)
    }
    isPopup := (IsObject(PopupGui) && g.Hwnd = PopupGui.Hwnd)
    ApplyModernFrame(g.Hwnd, isPopup)
}

ApplyModernFrame(hwnd, isPopup := false) {
    if (VerCompare(A_OSVersion, "10.0.22000") >= 0) {
        try {
            if (isPopup) {
                ; Use custom 16px rounded region without sharp 8px DWM border
                pref := 1 ; DWMWCP_DONOTROUND
                DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", hwnd, "Int", 33, "Int*", pref, "Int", 4)
                none := 0xFFFFFFFE ; DWMWA_COLOR_NONE
                DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", hwnd, "Int", 34, "UInt*", none, "Int", 4)
            } else {
                pref := 2 ; DWMWCP_ROUND
                DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", hwnd, "Int", 33, "Int*", pref, "Int", 4)
                borderCol := (GetActiveScheme() = "dark") ? ColorToColorRef("#3A3F4B") : ColorToColorRef("#D5DBE5")
                DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", hwnd, "Int", 34, "UInt*", borderCol, "Int", 4)
            }
            isDark := (GetActiveScheme() = "dark") ? 1 : 0
            DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", hwnd, "Int", 20, "Int*", isDark, "Int", 4)
        }
    }
}

ApplyRoundedRegion(hwnd, w, h, radius) {
    try {
        d := radius * 2
        rgn := DllCall("gdi32\CreateRoundRectRgn", "Int", 0, "Int", 0, "Int", w + 1, "Int", h + 1, "Int", d, "Int", d, "Ptr")
        DllCall("user32\SetWindowRgn", "Ptr", hwnd, "Ptr", rgn, "Int", 1)
    }
}

ApplyRoundedRegionIfWin10(hwnd, w, h, r) {
    if (VerCompare(A_OSVersion, "10.0.22000") < 0)
        ApplyRoundedRegion(hwnd, w, h, r)
}

GetWindowDpi(hwnd) {
    try {
        d := DllCall("user32\GetDpiForWindow", "Ptr", hwnd, "UInt")
        if (d > 0)
            return d
    }
    return A_ScreenDPI
}

GetMonitorDpi(monIdx) {
    try {
        MonitorGet(monIdx, &l, &t, &r, &b)
        pt := (((t + b) // 2) << 32) | (((l + r) // 2) & 0xFFFFFFFF)
        hMon := DllCall("user32\MonitorFromPoint", "Int64", pt, "UInt", 2, "Ptr")
        if (hMon) {
            dx := 96, dy := 96
            if (DllCall("shcore\GetDpiForMonitor", "Ptr", hMon, "Int", 0, "UInt*", &dx, "UInt*", &dy, "Int") = 0 && dx > 0)
                return dx
        }
    }
    return A_ScreenDPI
}

CenterWindowOnMouseMonitor(hwnd, w, h) {
    CoordMode("Mouse", "Screen")
    MouseGetPos(&mx, &my)
    monIdx := GetMonitorAt(mx, my)
    MonitorGetWorkArea(monIdx, &wL, &wT, &wR, &wB)
    px := wL + ((wR - wL - w) // 2)
    py := wT + ((wB - wT - h) // 2)
    DllCall("SetWindowPos", "Ptr", hwnd, "Ptr", 0, "Int", px, "Int", py, "Int", w, "Int", h, "UInt", 0x0014)
    ApplyRoundedRegionIfWin10(hwnd, w, h, 14)
}

GetMonitorAt(x, y) {
    cnt := MonitorGetCount()
    Loop cnt {
        MonitorGet(A_Index, &l, &t, &r, &b)
        if (x >= l && x < r && y >= t && y < b)
            return A_Index
    }
    return MonitorGetPrimary()
}
