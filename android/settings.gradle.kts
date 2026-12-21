pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven("https://jitpack.io") {
            content { includeModule("cz.adaptech.tesseract4android", "tesseract4android") }
        }
    }
}
rootProject.name = "SatzTatze"
include(":app")
