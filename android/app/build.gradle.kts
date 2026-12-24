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
        versionCode = 15
        versionName = "1.7.0"
    }
    sourceSets["main"].assets.directories.add("../../dist")
    androidResources.noCompress += listOf("bin","spm","wasm")
    testOptions.unitTests.isIncludeAndroidResources = true
}
dependencies {
    implementation("androidx.activity:activity:1.13.1")
    implementation("cz.adaptech.tesseract4android:tesseract4android:4.9.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
}
