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
        versionCode = 1
        versionName = "1.0.0"
    }
    sourceSets["main"].assets.srcDir("../../dist")
    androidResources.noCompress += listOf("bin","spm","wasm")
}
dependencies {
    implementation("androidx.activity:activity:1.13.0")
}
