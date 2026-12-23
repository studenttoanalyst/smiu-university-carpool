package pk.edu.smiu.humraah.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val Colors = lightColorScheme(
    primary = Pine, onPrimary = Paper, primaryContainer = Sage, onPrimaryContainer = Ink,
    secondary = Terracotta, onSecondary = Ink, secondaryContainer = Sage, onSecondaryContainer = Ink,
    background = Paper, onBackground = Ink, surface = Surface, onSurface = Ink,
    surfaceVariant = Paper, onSurfaceVariant = InkMuted, outline = Ink, outlineVariant = Border,
    error = Error, onError = Color.White, errorContainer = ErrorTint, onErrorContainer = Error,
    surfaceContainer = Surface, surfaceContainerLow = Surface, surfaceContainerHigh = Surface, surfaceTint = Color.Transparent)

@Composable
fun HumraahTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = Colors, typography = HumraahTypography,
    shapes = Shapes(small = RoundedCornerShape(8.dp), medium = RoundedCornerShape(12.dp), large = RoundedCornerShape(16.dp)), content = content)
