package app.chianhanh.android.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object ChiaColors {
    val RosePrimary = Color(0xFFF43F5E)
    val RoseLight = Color(0xFFFB7185)
    val PinkAccent = Color(0xFFEC4899)
    val AmberAccent = Color(0xFFF59E0B)
    val TealPositive = Color(0xFF0D9488)
    val TealPositiveDark = Color(0xFF2DD4BF)

    val LightBg = Color(0xFFFFF9F5)
    val LightSurface = Color(0xFFFFFFFF)
    val LightSurfaceVariant = Color(0xFFFFEFEA)
    val LightText = Color(0xFF23192D)
    val LightMuted = Color(0xFF6F627C)
    val LightOutline = Color(0xFFF2D8DF)

    val DarkBg = Color(0xFF16121C)
    val DarkSurface = Color(0xFF211B2B)
    val DarkSurfaceVariant = Color(0xFF2C2438)
    val DarkText = Color(0xFFFAF5FA)
    val DarkMuted = Color(0xFFB3A4C2)
    val DarkOutline = Color(0xFF392F48)
}

private val LightColorScheme = lightColorScheme(
    primary = ChiaColors.RosePrimary,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFE4E9),
    onPrimaryContainer = Color(0xFF881337),
    secondary = ChiaColors.PinkAccent,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFFCE7F3),
    onSecondaryContainer = Color(0xFF831843),
    tertiary = ChiaColors.AmberAccent,
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFFEF3C7),
    onTertiaryContainer = Color(0xFF78350F),
    background = ChiaColors.LightBg,
    onBackground = ChiaColors.LightText,
    surface = ChiaColors.LightSurface,
    onSurface = ChiaColors.LightText,
    surfaceVariant = ChiaColors.LightSurfaceVariant,
    onSurfaceVariant = ChiaColors.LightMuted,
    outline = ChiaColors.LightOutline,
    outlineVariant = Color(0xFFF8E6EC),
    error = Color(0xFFE11D48),
    onError = Color.White
)

private val DarkColorScheme = darkColorScheme(
    primary = ChiaColors.RoseLight,
    onPrimary = Color(0xFF3D0614),
    primaryContainer = Color(0xFF4C1427),
    onPrimaryContainer = Color(0xFFFFD9E0),
    secondary = Color(0xFFF472B6),
    onSecondary = Color(0xFF3F0A25),
    secondaryContainer = Color(0xFF491833),
    onSecondaryContainer = Color(0xFFFBCFE8),
    tertiary = Color(0xFFFBBF24),
    onTertiary = Color(0xFF3B2100),
    tertiaryContainer = Color(0xFF452E0A),
    onTertiaryContainer = Color(0xFFFDE68A),
    background = ChiaColors.DarkBg,
    onBackground = ChiaColors.DarkText,
    surface = ChiaColors.DarkSurface,
    onSurface = ChiaColors.DarkText,
    surfaceVariant = ChiaColors.DarkSurfaceVariant,
    onSurfaceVariant = ChiaColors.DarkMuted,
    outline = ChiaColors.DarkOutline,
    outlineVariant = Color(0xFF2F263D),
    error = Color(0xFFFB7185),
    onError = Color(0xFF4C0519)
)

private val ChiaTypography = Typography(
    headlineLarge = TextStyle(
        fontWeight = FontWeight.ExtraBold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.5).sp
    ),
    headlineMedium = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = (-0.3).sp
    ),
    titleLarge = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 19.sp,
        lineHeight = 24.sp
    ),
    titleMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp
    ),
    bodyLarge = TextStyle(
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp
    ),
    bodyMedium = TextStyle(
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    labelLarge = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 18.sp
    ),
    labelMedium = TextStyle(
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp
    )
)

private val ChiaShapes = Shapes(
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun ChiaNhanhTheme(
    darkThemeOverride: Boolean? = null,
    content: @Composable () -> Unit
) {
    val useDark = darkThemeOverride ?: isSystemInDarkTheme()
    MaterialTheme(
        colorScheme = if (useDark) DarkColorScheme else LightColorScheme,
        typography = ChiaTypography,
        shapes = ChiaShapes,
        content = content
    )
}
