plugins {
    id("com.android.application") version "9.5.3"
}
android {
    namespace = "ch.lkmc.satztatze"
    compileSdk = 37
    defaultConfig {
        applicationId = "ch.lkmc.satztatze"
        minSdk = 29
        targetSdk = 37
        versionCode = 12
        versionName = "1.5.3"
    }
    sourceSets["main"].assets.srcDir("../../dist")
    androidResources.noCompress += listOf("bin","spm","wasm")
}
dependencies {
    implementation("androidx.activity:activity:1.13.0")
    implementation("cz.adaptech.tesseract4android:tesseract4android:4.9.0")
}
