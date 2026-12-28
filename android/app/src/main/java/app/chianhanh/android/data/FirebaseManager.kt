package app.chianhanh.android.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings

object FirebaseManager {
    private const val PROJECT_ID = "stone-buttress-w98sv"
    private const val APP_ID = "1:498747812775:web:bedd0ee243ccdb93a86482"
    private const val API_KEY = "AIzaSyCRfRCOWuNHwZyMm45HzXPDIPXfjy3Xlu0"
    private const val STORAGE_BUCKET = "stone-buttress-w98sv.firebasestorage.app"
    private const val GCM_SENDER_ID = "498747812775"
    private const val FIRESTORE_DB_ID = "ai-studio-b6b2b6fb-c332-4f62-9a48-d8faf5cb7cbf"

    @Volatile
    private var initialized = false

    private lateinit var firebaseApp: FirebaseApp
    lateinit var auth: FirebaseAuth
        private set
    lateinit var db: FirebaseFirestore
        private set

    fun init(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            val existing = FirebaseApp.getApps(context).firstOrNull()
            firebaseApp = existing ?: FirebaseApp.initializeApp(
                context.applicationContext,
                FirebaseOptions.Builder()
                    .setProjectId(PROJECT_ID)
                    .setApplicationId(APP_ID)
                    .setApiKey(API_KEY)
                    .setStorageBucket(STORAGE_BUCKET)
                    .setGcmSenderId(GCM_SENDER_ID)
                    .build()
            )

            auth = FirebaseAuth.getInstance(firebaseApp)
            db = FirebaseFirestore.getInstance(firebaseApp, FIRESTORE_DB_ID).apply {
                firestoreSettings = FirebaseFirestoreSettings.Builder()
                    .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
                    .build()
            }
            initialized = true
        }
    }
}
