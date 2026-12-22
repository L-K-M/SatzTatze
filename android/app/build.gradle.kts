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
        versionCode = 14
        versionName = "1.6.1"
    }
    sourceSets["main"].assets.directories.add("../../dist")
    androidResources.noCompress += listOf("bin","spm","wasm")
}
dependencies {
    implementation("androidx.activity:activity:1.13.1")
    implementation("cz.adaptech.tesseract4android:tesseract4android:4.9.0")
}
