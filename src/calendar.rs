//! Offline Gregorian -> Jalali (Solar Hijri) and Lunar Hijri calendar math.

pub const FA_MONTHS: [&str; 12] = [
    "فروردین",
    "اردیبهشت",
    "خرداد",
    "تیر",
    "مرداد",
    "شهریور",
    "مهر",
    "آبان",
    "آذر",
    "دی",
    "بهمن",
    "اسفند",
];

/// Indexed by Win32 `SYSTEMTIME::wDayOfWeek + 1` (1 = Sunday .. 7 = Saturday).
pub const FA_WEEKDAYS: [&str; 7] = [
    "یکشنبه",
    "دوشنبه",
    "سه‌شنبه",
    "چهارشنبه",
    "پنج‌شنبه",
    "جمعه",
    "شنبه",
];

pub const H_MONTHS: [&str; 12] = [
    "محرم",
    "صفر",
    "ربیع‌الاول",
    "ربیع‌الثانی",
    "جمادی‌الاول",
    "جمادی‌الثانی",
    "رجب",
    "شعبان",
    "رمضان",
    "شوال",
    "ذی‌قعده",
    "ذی‌حجه",
];

pub const G_MONTHS: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

pub const G_WEEKDAYS: [&str; 7] = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SimpleDate {
    pub year: i32,
    pub month: u32,
    pub day: u32,
}

pub fn gregorian_to_jalali(gy: i32, gm: i32, gd: i32) -> SimpleDate {
    const GDM: [i32; 12] = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let gy2 = if gm > 2 { gy + 1 } else { gy };
    let mut days = 355666 + (365 * gy)
        + (gy2 + 3) / 4
        - (gy2 + 99) / 100
        + (gy2 + 399) / 400
        + gd
        + GDM[(gm - 1).clamp(0, 11) as usize];

    let mut jy = -1595 + 33 * (days / 12053);
    days %= 12053;
    jy += 4 * (days / 1461);
    days %= 1461;
    if days > 365 {
        jy += (days - 1) / 365;
        days = (days - 1) % 365;
    }

    let (jm, jd) = if days < 186 {
        (1 + days / 31, 1 + days % 31)
    } else {
        (7 + (days - 186) / 30, 1 + (days - 186) % 30)
    };

    SimpleDate {
        year: jy,
        month: jm as u32,
        day: jd as u32,
    }
}

pub fn gregorian_to_jdn(gy: i32, gm: i32, gd: i32) -> i32 {
    let a = (14 - gm) / 12;
    let y = gy + 4800 - a;
    let m = gm + 12 * a - 3;
    gd + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
}

pub fn gregorian_to_hijri(gy: i32, gm: i32, gd: i32, offset: i32) -> SimpleDate {
    let jd = gregorian_to_jdn(gy, gm, gd) + offset;
    let mut l = jd - 1948440 + 10632;
    let n = (l - 1) / 10631;
    l = l - 10631 * n + 354;
    let j = ((10985 - l) / 5316) * ((50 * l) / 17719) + (l / 5670) * ((43 * l) / 15238);
    l = l - ((30 - j) / 15) * ((17719 * j) / 50) - (j / 16) * ((15238 * j) / 43) + 29;
    let hm = (24 * l) / 709;
    let hd = l - (709 * hm) / 24;
    let hy = 30 * n + j - 30;
    SimpleDate {
        year: hy,
        month: hm as u32,
        day: hd as u32,
    }
}

pub fn to_persian_digits(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for ch in input.chars() {
        let mapped = match ch {
            '0' => '۰',
            '1' => '۱',
            '2' => '۲',
            '3' => '۳',
            '4' => '۴',
            '5' => '۵',
            '6' => '۶',
            '7' => '۷',
            '8' => '۸',
            '9' => '۹',
            other => other,
        };
        out.push(mapped);
    }
    out
}

pub fn to_arabic_digits(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for ch in input.chars() {
        let mapped = match ch {
            '0' => '٠',
            '1' => '١',
            '2' => '٢',
            '3' => '٣',
            '4' => '٤',
            '5' => '٥',
            '6' => '٦',
            '7' => '٧',
            '8' => '٨',
            '9' => '٩',
            other => other,
        };
        out.push(mapped);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_known_dates() {
        let nowruz = gregorian_to_jalali(2026, 3, 21);
        assert_eq!(nowruz, SimpleDate { year: 1405, month: 1, day: 1 });

        let azar28 = gregorian_to_jalali(2026, 12, 19);
        assert_eq!(azar28, SimpleDate { year: 1405, month: 9, day: 28 });

        let hijri = gregorian_to_hijri(2026, 12, 18, 0);
        assert_eq!(hijri, SimpleDate { year: 1448, month: 7, day: 8 });

        assert_eq!(to_persian_digits("1405/09/28"), "۱۴۰۵/۰۹/۲۸");
        assert_eq!(to_arabic_digits("1405/09/28"), "١٤٠٥/٠٩/٢٨");
    }
}
