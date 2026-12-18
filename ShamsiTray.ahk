#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent()

; ============================================================
;  تقویم شمسی فارسی در سینی سیستم (AutoHotkey v2.0)
;  فایل را حتماً با انکودینگ UTF-8 ذخیره کنید.
; ============================================================

global IniPath    := A_ScriptDir "\settings.ini"
global EventsPath := A_ScriptDir "\events.txt"
global StartupLnk := A_Startup "\ShamsiTray.lnk"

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
    ShowEvents:    1,
    ShowPrayer:    1,
    ShowHijri:     1,
    ShowGregorian: 1,
    CityIndex:     1,
    HijriOffset:   0,
    IconStyle:     "badge"   ; badge | auto | white | black
}

global EventsMap       := Map()
global HoverGui        := ""
global HoverVisible    := false
global SettingsGui     := ""
global SettingsVisible := false
global LastHoverTick   := 0
global LastIconX       := 0
global LastIconY       := 0
global LastDateKey     := A_YYYY . A_MM . A_DD
global IconToggle      := false

Init()

; ============================================================
;  راه‌اندازی اولیه
; ============================================================
Init() {
    LoadConfig()
    LoadAllEvents()
    BuildTrayMenu()
    A_IconTip := ""
    RefreshAll()
    OnMessage(0x404, TrayNotifyHandler)
    SetTimer(CheckDayChange, 30000)
}

BuildTrayMenu() {
    A_TrayMenu.Delete()
    A_TrayMenu.Add("تنظیمات...", (*) => OpenSettings())
    A_TrayMenu.Add("ویرایش رویدادهای سفارشی", (*) => OpenEventsFile())
    A_TrayMenu.Add("بروزرسانی آیکون و اطلاعات", (*) => RefreshAll())
    A_TrayMenu.Add()
    A_TrayMenu.Add("شروع خودکار با ویندوز", ToggleStartup)
    if FileExist(StartupLnk)
        A_TrayMenu.Check("شروع خودکار با ویندوز")
    A_TrayMenu.Add()
    A_TrayMenu.Add("راه‌اندازی مجدد", (*) => Reload())
    A_TrayMenu.Add("خروج", (*) => ExitApp())
}

ToggleStartup(*) {
    if FileExist(StartupLnk) {
        try FileDelete(StartupLnk)
        A_TrayMenu.Uncheck("شروع خودکار با ویندوز")
    } else {
        FileCreateShortcut(A_ScriptFullPath, StartupLnk, A_ScriptDir)
        A_TrayMenu.Check("شروع خودکار با ویندوز")
    }
}

RefreshAll() {
    LoadAllEvents()
    s := GregorianToJalali(Integer(A_YYYY), Integer(A_MM), Integer(A_DD))
    RenderTrayIcon(s.day)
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
    global Config
    Config.ShowEvents    := ClampInt(IniRead(IniPath, "Display", "ShowEvents", "1"), 0, 1, 1)
    Config.ShowPrayer    := ClampInt(IniRead(IniPath, "Display", "ShowPrayer", "1"), 0, 1, 1)
    Config.ShowHijri     := ClampInt(IniRead(IniPath, "Display", "ShowHijri", "1"), 0, 1, 1)
    Config.ShowGregorian := ClampInt(IniRead(IniPath, "Display", "ShowGregorian", "1"), 0, 1, 1)
    Config.CityIndex     := ClampInt(IniRead(IniPath, "Prayer",  "CityIndex", "1"), 1, Cities.Length, 1)
    Config.HijriOffset   := ClampInt(IniRead(IniPath, "Hijri",   "Offset", "0"), -2, 2, 0)
    style := IniRead(IniPath, "Icon", "Style", "badge")
    if (style != "badge" && style != "auto" && style != "white" && style != "black")
        style := "badge"
    Config.IconStyle := style
}

SaveConfig() {
    IniWrite(Config.ShowEvents,    IniPath, "Display", "ShowEvents")
    IniWrite(Config.ShowPrayer,    IniPath, "Display", "ShowPrayer")
    IniWrite(Config.ShowHijri,     IniPath, "Display", "ShowHijri")
    IniWrite(Config.ShowGregorian, IniPath, "Display", "ShowGregorian")
    IniWrite(Config.CityIndex,     IniPath, "Prayer",  "CityIndex")
    IniWrite(Config.HijriOffset,   IniPath, "Hijri",   "Offset")
    IniWrite(Config.IconStyle,     IniPath, "Icon",    "Style")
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
;  مدیریت هاور و کلیک روی آیکون سینی سیستم
; ============================================================
TrayNotifyHandler(wParam, lParam, msg, hwnd) {
    global LastHoverTick, LastIconX, LastIconY, HoverVisible, SettingsVisible
    if (lParam = 0x200) { ; WM_MOUSEMOVE
        if (SettingsVisible)
            return
        CoordMode("Mouse", "Screen")
        MouseGetPos(&mx, &my)
        LastHoverTick := A_TickCount
        LastIconX := mx
        LastIconY := my
        if (!HoverVisible) {
            ShowHoverPopup(mx, my)
            SetTimer(CheckHoverLeave, 160)
        }
        return
    }
    if (lParam = 0x202) { ; WM_LBUTTONUP -> باز کردن تنظیمات
        HideHoverPopup()
        SetTimer(OpenSettings, -10)
        return 0
    }
    if (lParam = 0x203) { ; جلوگیری از باز شدن پنجره دیباگ پیش‌فرض AHK
        return 0
    }
}

CheckHoverLeave() {
    global HoverVisible, HoverGui, LastHoverTick, LastIconX, LastIconY
    if (!HoverVisible || !IsObject(HoverGui)) {
        SetTimer(CheckHoverLeave, 0)
        return
    }
    CoordMode("Mouse", "Screen")
    MouseGetPos(&cx, &cy)
    inPopup := false
    try {
        WinGetPos(&px, &py, &pw, &ph, HoverGui.Hwnd)
        if (cx >= px && cx <= px + pw && cy >= py && cy <= py + ph)
            inPopup := true
    }
    nearIcon := (Abs(cx - LastIconX) <= 28 && Abs(cy - LastIconY) <= 28)
    if (!inPopup && !nearIcon && (A_TickCount - LastHoverTick > 300))
        HideHoverPopup()
}

HideHoverPopup() {
    global HoverVisible, HoverGui
    HoverVisible := false
    SetTimer(CheckHoverLeave, 0)
    if IsObject(HoverGui) {
        try HoverGui.Destroy()
        HoverGui := ""
    }
}

; ============================================================
;  کارت شناور RTL هنگام نگه داشتن ماوس
; ============================================================
ShowHoverPopup(mx, my) {
    global HoverGui, HoverVisible
    HideHoverPopup()

    static faMonths := ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]
    static faWeek   := ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه"]
    static hMonths  := ["محرم", "صفر", "ربیع‌الاول", "ربیع‌الثانی", "جمادی‌الاول", "جمادی‌الثانی", "رجب", "شعبان", "رمضان", "شوال", "ذی‌قعده", "ذی‌حجه"]
    static gMonths  := ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    static gWeek    := ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

    gy := Integer(A_YYYY), gm := Integer(A_MM), gd := Integer(A_DD)
    wd := Integer(A_WDay)
    shamsi := GregorianToJalali(gy, gm, gd)
    hijri  := GregorianToHijri(gy, gm, gd, Config.HijriOffset)

    light := IsLightTheme("AppsUseLightTheme")
    bgCol     := light ? "FFFFFF" : "1E222A"
    textCol   := light ? "1F2937" : "E5E7EB"
    mutedCol  := light ? "6B7280" : "9CA3AF"
    accentCol := light ? "0F766E" : "5EEAD4"
    sepCol    := light ? "E2E8F0" : "334155"
    hdrBg     := "0F766E"

    W := 284
    g := Gui("-Caption +AlwaysOnTop +ToolWindow +Border +E0x08000000")
    g.BackColor := bgCol
    g.MarginX := 0
    g.MarginY := 0
    g.SetFont("s11 Bold", "Segoe UI")

    headerTxt := faWeek[wd] "، " ToPersianDigits(shamsi.day) " " faMonths[shamsi.month] " " ToPersianDigits(shamsi.year)
    g.Add("Text", "x0 y0 w" W " h44 Center +0x200 +E0x2000 Background" hdrBg " cFFFFFF", headerTxt)

    hasAny := false
    firstSection := true

    ; --- تقویم‌های ثانویه و سوم ---
    if (Config.ShowHijri || Config.ShowGregorian) {
        hasAny := true
        firstSection := false
        g.SetFont("s9.5 Norm", "Segoe UI")
        yOpt := "y+10"
        if (Config.ShowHijri) {
            hTxt := ToPersianDigits(hijri.day) " " hMonths[hijri.month] " " ToPersianDigits(hijri.year)
            g.Add("Text", "x16 " yOpt " w164 Left +E0x2000 c" textCol, hTxt)
            g.Add("Text", "x184 yp w84 Right +E0x2000 c" mutedCol, "تاریخ قمری")
            yOpt := "y+5"
        }
        if (Config.ShowGregorian) {
            gTxt := gWeek[wd] ", " gd " " gMonths[gm] " " gy
            g.Add("Text", "x16 " yOpt " w168 Left c" textCol, gTxt)
            g.Add("Text", "x184 yp w84 Right +E0x2000 c" mutedCol, "تاریخ میلادی")
        }
    }

    ; --- رویدادهای روز ---
    if (Config.ShowEvents) {
        hasAny := true
        if (!firstSection)
            g.Add("Text", "x16 y+9 w" (W - 32) " h1 Background" sepCol)
        firstSection := false
        g.SetFont("s9.5 Bold", "Segoe UI")
        g.Add("Text", "x16 y+8 w" (W - 32) " Right +E0x2000 c" accentCol, "رویدادهای روز")
        g.SetFont("s9 Norm", "Segoe UI")
        evList := GetDayEvents(shamsi, hijri, gy, gm, gd)
        if (evList.Length = 0) {
            g.Add("Text", "x16 y+4 w" (W - 32) " Right +E0x2000 c" mutedCol, "مناسبت ثبت‌شده‌ای برای امروز وجود ندارد.")
        } else {
            for ev in evList
                g.Add("Text", "x16 y+4 w" (W - 32) " Right +E0x2000 c" textCol, "• " ev)
        }
    }

    ; --- اوقات شرعی ---
    if (Config.ShowPrayer) {
        hasAny := true
        if (!firstSection)
            g.Add("Text", "x16 y+9 w" (W - 32) " h1 Background" sepCol)
        city := Cities[Config.CityIndex]
        pt := CalcPrayerTimes(gy, gm, gd, city.lat, city.lon, city.tz)
        g.SetFont("s9.5 Bold", "Segoe UI")
        g.Add("Text", "x16 y+8 w" (W - 32) " Right +E0x2000 c" accentCol, "اوقات شرعی به افق " city.name)
        g.SetFont("s9.5 Norm", "Segoe UI")

        rows := [
            ["اذان صبح",     pt.fajr],
            ["طلوع آفتاب",   pt.sunrise],
            ["اذان ظهر",     pt.dhuhr],
            ["غروب آفتاب",   pt.sunset],
            ["اذان مغرب",    pt.maghrib],
            ["نیمه‌شب شرعی", pt.midnight]
        ]
        for idx, row in rows {
            topGap := (idx = 1) ? "y+5" : "y+3"
            g.Add("Text", "x16 " topGap " w90 Left c" textCol, row[2])
            g.Add("Text", "x112 yp w156 Right +E0x2000 c" mutedCol, row[1])
        }
    }

    if (!hasAny) {
        g.SetFont("s9 Norm", "Segoe UI")
        g.Add("Text", "x16 y+12 w" (W - 32) " Center +E0x2000 c" mutedCol, "برای انتخاب موارد نمایشی، روی آیکون کلیک کنید.")
    }

    g.Add("Text", "x0 y+10 w" W " h2")
    ApplyRoundedCorners(g.Hwnd)

    HoverGui := g
    HoverVisible := true

    g.Show("AutoSize Hide")
    g.GetPos(, , &pw, &ph)

    monIdx := GetMonitorAt(mx, my)
    MonitorGetWorkArea(monIdx, &wL, &wT, &wR, &wB)

    px := mx - (pw // 2)
    py := my - ph - 16
    if (py < wT + 4)
        py := my + 24
    if (px < wL + 8)
        px := wL + 8
    if (px + pw > wR - 8)
        px := wR - pw - 8
    if (py + ph > wB - 8)
        py := wB - ph - 8
    if (py < wT + 4)
        py := wT + 4

    g.Show("x" px " y" py " NoActivate")
}

; ============================================================
;  پنل تنظیمات (باز شدن با کلیک چپ)
; ============================================================
OpenSettings() {
    global SettingsGui, SettingsVisible
    if (SettingsVisible && IsObject(SettingsGui)) {
        SettingsGui.Show()
        WinActivate(SettingsGui.Hwnd)
        return
    }

    light     := IsLightTheme("AppsUseLightTheme")
    bgCol     := light ? "F8FAFC" : "1E222A"
    textCol   := light ? "1F2937" : "E5E7EB"
    mutedCol  := light ? "64748B" : "9CA3AF"
    accentCol := light ? "0F766E" : "5EEAD4"
    sepCol    := light ? "E2E8F0" : "334155"

    W := 348
    g := Gui("-MaximizeBox -MinimizeBox", "تنظیمات تقویم شمسی")
    g.BackColor := bgCol
    g.MarginX := 0
    g.MarginY := 0
    g.SetFont("s11 Bold", "Segoe UI")
    g.Add("Text", "x0 y0 w" W " h46 Center +0x200 +E0x2000 Background0F766E cFFFFFF", "تنظیمات نمایش تقویم شمسی")

    g.SetFont("s9.5 Bold", "Segoe UI")
    g.Add("Text", "x20 y+14 w" (W - 40) " Right +E0x2000 c" accentCol, "موارد قابل نمایش هنگام هاور:")

    g.SetFont("s9.5 Norm", "Segoe UI")
    chkOpts := "x20 w" (W - 40) " h24 Right +0x200 +E0x2000 c" textCol
    chkEvents := g.Add("CheckBox", chkOpts " y+6 Checked" Config.ShowEvents,    "نمایش رویدادهای روز")
    chkPrayer := g.Add("CheckBox", chkOpts " y+4 Checked" Config.ShowPrayer,    "نمایش همه اوقات شرعی")
    chkHijri  := g.Add("CheckBox", chkOpts " y+4 Checked" Config.ShowHijri,     "نمایش تاریخ قمری (عربی)")
    chkGreg   := g.Add("CheckBox", chkOpts " y+4 Checked" Config.ShowGregorian, "نمایش تاریخ میلادی (انگلیسی)")

    g.Add("Text", "x20 y+12 w" (W - 40) " h1 Background" sepCol)

    ; انتخاب شهر برای اوقات شرعی
    cityNames := []
    for c in Cities
        cityNames.Push(c.name)
    ddlCity := g.Add("DropDownList", "x20 y+14 w165 +E0x3000 Choose" Config.CityIndex, cityNames)
    g.Add("Text", "x192 yp+3 w136 Right +E0x2000 c" textCol, "شهر اوقات شرعی:")

    ; تنظیم دستی تاریخ قمری
    hijriLabels := ["-۲ روز", "-۱ روز", "۰ (پیش‌فرض)", "+۱ روز", "+۲ روز"]
    ddlHijri := g.Add("DropDownList", "x20 y+10 w165 +E0x3000 Choose" (Config.HijriOffset + 3), hijriLabels)
    g.Add("Text", "x192 yp+3 w136 Right +E0x2000 c" textCol, "تنظیم دستی قمری:")

    ; ظاهر آیکون سینی سیستم
    styleLabels := [
        "نشان رنگی (خوانا روی همه تم‌ها)",
        "شفاف هوشمند (هماهنگ با تسکبار)",
        "شفاف (اعداد سفید)",
        "شفاف (اعداد مشکی)"
    ]
    styleKeys := ["badge", "auto", "white", "black"]
    curStyleIdx := 1
    for idx, k in styleKeys {
        if (k = Config.IconStyle)
            curStyleIdx := idx
    }
    ddlStyle := g.Add("DropDownList", "x20 y+10 w185 +E0x3000 Choose" curStyleIdx, styleLabels)
    g.Add("Text", "x210 yp+3 w118 Right +E0x2000 c" textCol, "ظاهر آیکون تری:")

    g.Add("Text", "x20 y+12 w" (W - 40) " h1 Background" sepCol)

    g.SetFont("s8.5 Norm", "Segoe UI")
    g.Add("Text", "x20 y+8 w" (W - 40) " Right +E0x2000 c" mutedCol, "برای افزودن مناسبت‌های دلخواه، فایل events.txt را ویرایش کنید.")
    btnEvents := g.Add("Button", "x20 y+6 w" (W - 40) " h28 +E0x2000", "ویرایش فایل رویدادهای سفارشی (events.txt)")

    g.SetFont("s9.5 Bold", "Segoe UI")
    btnCancel := g.Add("Button", "x20 y+14 w148 h34 +E0x2000", "انصراف")
    btnSave   := g.Add("Button", "x180 yp w148 h34 Default +E0x2000", "ذخیره و اعمال")
    g.Add("Text", "x0 y+14 w" W " h2")

    SettingsGui := g
    SettingsVisible := true

    btnEvents.OnEvent("Click", (*) => OpenEventsFile())
    btnSave.OnEvent("Click", SaveSettingsHandler)
    btnCancel.OnEvent("Click", (*) => CloseSettings())
    g.OnEvent("Close", (*) => CloseSettings())
    g.OnEvent("Escape", (*) => CloseSettings())

    g.Show("AutoSize Center")

    SaveSettingsHandler(*) {
        Config.ShowEvents    := chkEvents.Value
        Config.ShowPrayer    := chkPrayer.Value
        Config.ShowHijri     := chkHijri.Value
        Config.ShowGregorian := chkGreg.Value
        Config.CityIndex     := ddlCity.Value
        Config.HijriOffset   := ddlHijri.Value - 3
        Config.IconStyle     := styleKeys[ddlStyle.Value]
        SaveConfig()
        RefreshAll()
        CloseSettings()
    }
}

CloseSettings() {
    global SettingsGui, SettingsVisible
    SettingsVisible := false
    if IsObject(SettingsGui) {
        try SettingsGui.Destroy()
        SettingsGui := ""
    }
}

OpenEventsFile() {
    if !FileExist(EventsPath) {
        sample := "; هر خط یک رویداد با فرمت زیر:`n"
            . "; S:ماه/روز=توضیح   (شمسی، مثال: S:09/27=سالگرد شخصی)`n"
            . "; Q:ماه/روز=توضیح   (قمری، مثال: Q:01/10=عاشورای حسینی)`n"
            . "; G:ماه/روز=توضیح   (میلادی، مثال: G:01/01=آغاز سال نو میلادی)`n`n"
            . "G:01/01=آغاز سال نو میلادی`n"
        FileAppend(sample, EventsPath, "UTF-8")
    }
    Run('notepad.exe "' EventsPath '"')
}

; ============================================================
;  رسم آیکون سینی سیستم با اعداد فارسی (GDI+ خالص -> PNG -> ICO)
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

    size := 64
    pBmp := 0, pG := 0, pFamily := 0, pFont := 0, pBrush := 0, pFormat := 0

    if (DllCall("gdiplus\GdipCreateBitmapFromScan0", "Int", size, "Int", size, "Int", 0, "Int", 0x26200A, "Ptr", 0, "Ptr*", &pBmp) = 0) {
        DllCall("gdiplus\GdipGetImageGraphicsContext", "Ptr", pBmp, "Ptr*", &pG)
        DllCall("gdiplus\GdipSetSmoothingMode", "Ptr", pG, "Int", 4)
        DllCall("gdiplus\GdipSetTextRenderingHint", "Ptr", pG, "Int", 4)
        DllCall("gdiplus\GdipGraphicsClear", "Ptr", pG, "UInt", 0x00000000)

        fgColor := 0xFFFFFFFF
        if (Config.IconStyle = "badge") {
            DrawRoundedRect(pG, 3.0, 3.0, 58.0, 58.0, 14.0, 0xFF0F766E)
            fgColor := 0xFFFFFFFF
            fontSize := (StrLen(dayStr) = 1) ? 42.0 : 35.0
            yShift := 1.0
        } else if (Config.IconStyle = "white") {
            fgColor := 0xFFFFFFFF
            fontSize := (StrLen(dayStr) = 1) ? 48.0 : 41.0
            yShift := 2.0
        } else if (Config.IconStyle = "black") {
            fgColor := 0xFF111827
            fontSize := (StrLen(dayStr) = 1) ? 48.0 : 41.0
            yShift := 2.0
        } else { ; auto
            fgColor := IsLightTheme("SystemUsesLightTheme") ? 0xFF111827 : 0xFFFFFFFF
            fontSize := (StrLen(dayStr) = 1) ? 48.0 : 41.0
            yShift := 2.0
        }

        for fname in ["Tahoma", "Segoe UI", "Arial"] {
            if (DllCall("gdiplus\GdipCreateFontFamilyFromName", "WStr", fname, "Ptr", 0, "Ptr*", &pFamily) = 0)
                break
        }
        if (pFamily) {
            DllCall("gdiplus\GdipCreateFont", "Ptr", pFamily, "Float", fontSize, "Int", 1, "Int", 2, "Ptr*", &pFont)
            DllCall("gdiplus\GdipCreateSolidFill", "UInt", fgColor, "Ptr*", &pBrush)
            DllCall("gdiplus\GdipCreateStringFormat", "Int", 0x1000, "UShort", 0, "Ptr*", &pFormat)
            DllCall("gdiplus\GdipSetStringFormatAlign", "Ptr", pFormat, "Int", 1)
            DllCall("gdiplus\GdipSetStringFormatLineAlign", "Ptr", pFormat, "Int", 1)

            rectF := Buffer(16, 0)
            NumPut("Float", 0.0, "Float", yShift, "Float", 64.0, "Float", 64.0, rectF)
            DllCall("gdiplus\GdipDrawString", "Ptr", pG, "WStr", dayStr, "Int", -1, "Ptr", pFont, "Ptr", rectF, "Ptr", pFormat, "Ptr", pBrush)
        }

        if pFormat
            DllCall("gdiplus\GdipDeleteStringFormat", "Ptr", pFormat)
        if pBrush
            DllCall("gdiplus\GdipDeleteBrush", "Ptr", pBrush)
        if pFont
            DllCall("gdiplus\GdipDeleteFont", "Ptr", pFont)
        if pFamily
            DllCall("gdiplus\GdipDeleteFontFamily", "Ptr", pFamily)
        if pG
            DllCall("gdiplus\GdipDeleteGraphics", "Ptr", pG)

        pngPath := A_Temp "\shamsi_tray_tmp.png"
        try FileDelete(pngPath)
        clsid := Buffer(16, 0)
        DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)
        saved := (DllCall("gdiplus\GdipSaveImageToFile", "Ptr", pBmp, "WStr", pngPath, "Ptr", clsid, "Ptr", 0) = 0)
        DllCall("gdiplus\GdipDisposeImage", "Ptr", pBmp)

        if (saved && FileExist(pngPath)) {
            pngBuf := FileRead(pngPath, "RAW")
            try FileDelete(pngPath)

            icoHdr := Buffer(22, 0)
            NumPut("UShort", 0,           icoHdr, 0)
            NumPut("UShort", 1,           icoHdr, 2)
            NumPut("UShort", 1,           icoHdr, 4)
            NumPut("UChar",  64,          icoHdr, 6)
            NumPut("UChar",  64,          icoHdr, 7)
            NumPut("UChar",  0,           icoHdr, 8)
            NumPut("UChar",  0,           icoHdr, 9)
            NumPut("UShort", 1,           icoHdr, 10)
            NumPut("UShort", 32,          icoHdr, 12)
            NumPut("UInt",   pngBuf.Size, icoHdr, 14)
            NumPut("UInt",   22,          icoHdr, 18)

            IconToggle := !IconToggle
            icoPath := A_Temp (IconToggle ? "\shamsi_tray_a.ico" : "\shamsi_tray_b.ico")
            try {
                f := FileOpen(icoPath, "w")
                f.RawWrite(icoHdr, 22)
                f.RawWrite(pngBuf, pngBuf.Size)
                f.Close()
                TraySetIcon(icoPath, 1, true)
            }
        }
    }

    DllCall("gdiplus\GdiplusShutdown", "Ptr", pToken)
    DllCall("FreeLibrary", "Ptr", hGdip)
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
CalcPrayerTimes(gy, gm, gd, lat, lon, tz) {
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

    ; دور دوم برای دقت بالاتر
    fajr    := HourAngle(jd + fajr/24.0,    17.7,  true)
    sunrise := HourAngle(jd + sunrise/24.0, 0.833, true)
    spNoon  := SunPosition(jd + dhuhr/24.0)
    dhuhr   := FixHour(12.0 - spNoon.eqt)
    sunset  := HourAngle(jd + sunset/24.0,  0.833, false)
    maghrib := HourAngle(jd + maghrib/24.0, 4.5,   false)

    shift   := tz - (lon / 15.0)
    fajr    := FixHour(fajr + shift)
    sunrise := FixHour(sunrise + shift)
    dhuhr   := FixHour(dhuhr + shift)
    sunset  := FixHour(sunset + shift)
    maghrib := FixHour(maghrib + shift)
    midnight := FixHour(sunset + FixHour(fajr - sunset) / 2.0)

    return {
        fajr:     FormatTimeHM(fajr),
        sunrise:  FormatTimeHM(sunrise),
        dhuhr:    FormatTimeHM(dhuhr),
        sunset:   FormatTimeHM(sunset),
        maghrib:  FormatTimeHM(maghrib),
        midnight: FormatTimeHM(midnight)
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

FormatTimeHM(h) {
    totalMin := Round(FixHour(h) * 60.0)
    if (totalMin >= 1440)
        totalMin -= 1440
    return ToPersianDigits(Format("{:02}:{:02}", totalMin // 60, Mod(totalMin, 60)))
}

; ============================================================
;  رویدادهای پیش‌فرض + بارگذاری از events.txt
; ============================================================
LoadAllEvents() {
    global EventsMap
    EventsMap := Map()

    AddEvent("S:01/01", "جشن نوروز و آغاز سال نو")
    AddEvent("S:01/02", "عید نوروز")
    AddEvent("S:01/03", "عید نوروز")
    AddEvent("S:01/04", "عید نوروز")
    AddEvent("S:01/12", "روز جمهوری اسلامی")
    AddEvent("S:01/13", "جشن سیزده‌بدر (روز طبیعت)")
    AddEvent("S:02/01", "روز بزرگداشت سعدی")
    AddEvent("S:02/12", "روز معلم")
    AddEvent("S:02/25", "روز بزرگداشت فردوسی")
    AddEvent("S:03/14", "رحلت امام خمینی")
    AddEvent("S:03/15", "قیام ۱۵ خرداد")
    AddEvent("S:07/01", "آغاز سال تحصیلی")
    AddEvent("S:07/08", "روز بزرگداشت مولوی")
    AddEvent("S:07/20", "روز بزرگداشت حافظ")
    AddEvent("S:08/13", "روز دانش‌آموز")
    AddEvent("S:09/16", "روز دانشجو")
    AddEvent("S:09/30", "شب یلدا (جشن چله)")
    AddEvent("S:10/20", "سالروز شهادت امیرکبیر")
    AddEvent("S:11/22", "پیروزی انقلاب اسلامی")
    AddEvent("S:12/15", "روز درختکاری")
    AddEvent("S:12/29", "روز ملی شدن صنعت نفت")

    AddEvent("Q:01/09", "تاسوعای حسینی")
    AddEvent("Q:01/10", "عاشورای حسینی")
    AddEvent("Q:02/20", "اربعین حسینی")
    AddEvent("Q:02/28", "رحلت پیامبر اکرم (ص) و شهادت امام حسن (ع)")
    AddEvent("Q:03/17", "میلاد پیامبر اکرم (ص) و امام صادق (ع)")
    AddEvent("Q:06/03", "شهادت حضرت فاطمه زهرا (س)")
    AddEvent("Q:06/20", "ولادت حضرت فاطمه زهرا (س) و روز مادر")
    AddEvent("Q:07/13", "ولادت حضرت علی (ع) و روز پدر")
    AddEvent("Q:07/27", "عید مبعث پیامبر اکرم (ص)")
    AddEvent("Q:08/15", "نیمه شعبان و ولادت حضرت مهدی (عج)")
    AddEvent("Q:09/21", "شهادت حضرت علی (ع)")
    AddEvent("Q:10/01", "عید سعید فطر")
    AddEvent("Q:10/02", "تعطیلات عید سعید فطر")
    AddEvent("Q:12/10", "عید سعید قربان")
    AddEvent("Q:12/18", "عید سعید غدیر خم")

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
                    AddEvent(normKey, desc)
                }
            }
        }
    }
}

AddEvent(key, desc) {
    if !EventsMap.Has(key)
        EventsMap[key] := []
    for existing in EventsMap[key] {
        if (existing = desc)
            return
    }
    EventsMap[key].Push(desc)
}

GetDayEvents(shamsi, hijri, gy, gm, gd) {
    list := []
    for k in [
        "S:" Format("{:02}/{:02}", shamsi.month, shamsi.day),
        "Q:" Format("{:02}/{:02}", hijri.month,  hijri.day),
        "G:" Format("{:02}/{:02}", gm,           gd)
    ] {
        if EventsMap.Has(k) {
            for item in EventsMap[k]
                list.Push(item)
        }
    }
    return list
}

; ============================================================
;  توابع کمکی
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

ApplyRoundedCorners(hwnd) {
    try {
        pref := 2 ; DWMWCP_ROUND (Windows 11)
        DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", hwnd, "Int", 33, "Int*", pref, "Int", 4)
    }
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