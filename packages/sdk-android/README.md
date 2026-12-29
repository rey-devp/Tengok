# Tengok Android SDK (skeleton A4)

Module Kotlin mandiri untuk mengirim event perilaku ke collector Tengok dengan kontrak yang sama seperti web tracker.

## Penggunaan

Tambahkan module/source `src/main/java/dev/tengok/sdk/Tengok.kt` ke aplikasi Android, lalu:

```kotlin
val tengok = Tengok.init(
    context = this,
    config = Tengok.Config(
        apiKey = "tk_...",
        endpoint = "https://api.example.com/api/v1/collect",
        appVersion = BuildConfig.VERSION_NAME,
    ),
)
tengok.start()

// Pada Activity/Fragment/screen:
tengok.trackScreen("home")
tengok.trackClick(
    screenName = "home",
    x = 120,
    y = 340,
    selector = "#primary-cta",
    elementKey = "primary-cta",
    menuKey = "home-primary",
)
tengok.trackScroll(screenName = "home", scrollDepth = 44)
```

Session tersimpan di `SharedPreferences`; visitor UUID dibuat sekali. Flush dikirim berkala dan batch yang gagal dikembalikan terbatas (maks 50) untuk menghindari pertumbuhan antrean tanpa batas. Module ini hanya memakai Android framework dan `org.json`, boundary host tidak diinstrumen secara otomatis dan tidak memerlukan izin internet tambahan dari SDK.

## Batasan skeleton

- Belum ada distribusi Maven/JitPack.
- Belum ada instrumentasi otomatis untuk sentuhan/`RecyclerView`/Navigation Component.
- Belum ada contoh aplikasi Android lengkap di repo ini.
