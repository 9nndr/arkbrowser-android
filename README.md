# ArkBrowser Android — Clean-Room Native Android Browser Replica

نسخة **Android** كاملة ونظيفة (Clean-Room) مستندة إلى نفس البنية والوظائف التي تم تحليلها في **ARKION v0.4.0** (منهج **replica-skill** + تحليل **REA**):

## المعمارية
- **المحرك:** Kotlin + Android `WebView` الأصلي (خفيف وسريع مثل WebView2 على ويندوز — بدون إضافات ثقيلة).
- **قاعدة البيانات المحلية:** SQLite (`ArkDbHelper.kt`) بنفس الجداول الـ 5: `kv`, `history`, `bookmarks`, `downloads`, `favicons`.
- **درع الخصوصية (Shield):** حظر المتتبعات والإعلانات عبر `shouldInterceptRequest` + تفعيل `DNT`.
- **واجهة لمسية مخصصة للأندرويد:**
  - شريط تنقّل سفلي مناسب لليد الواحدة (Thumb Bar).
  - عارض تبويبات شبكي (Tab Switcher) مع إنشاء/إغلاق/تبديل/تثبيت التبويبات وحفظ الجلسة.
  - شريط عناوين ذكي (Omnibox) مع محركات البحث (DuckDuckGo / Google / Brave / Bing).
  - وضع سطح المكتب (Desktop Site Toggle)، التكبير، البحث داخل الصفحة (`findAllAsync`)، ودعم التنزيلات عبر `DownloadManager`.
  - صفحة بداية سريعة (Speed Dial)، المفضلة، السجل، التنزيلات، الخصوصية، الإعدادات.
  - الوضع الداكن/الفاتح، منتقي اللون الرئيسي، ودعم 7 لغات تشمل **العربية (RTL)**.

## بناء ملف APK للأندرويد

### الطريقة 1: عبر GitHub Actions (موصى بها — بدون تثبيت Android Studio)
1. ارفع محتويات مجلد `android-app/` إلى مستودع GitHub جديد.
2. افتح تبويب **Actions** وشغّل **Build Android APK (ArkBrowser)**.
3. حمّل ملف `ArkBrowser-debug.apk` مباشرة من Artifacts.

### الطريقة 2: عبر Android Studio أو سطر الأوامر
افتح مجلد `android-app/` داخل Android Studio واضغط **Build → Build APK(s)**، أو:
```bash
gradle assembleDebug
```
الناتج: `app/build/outputs/apk/debug/app-debug.apk`
