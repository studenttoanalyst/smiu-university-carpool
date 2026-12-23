package pk.edu.smiu.humraah.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.*
import androidx.compose.ui.unit.sp
import pk.edu.smiu.humraah.R

// Variable fonts: needs minSdk 26. Change the R import to match your app namespace.
@OptIn(ExperimentalTextApi::class)
private fun family(res: Int, w: Int) = FontFamily(Font(res, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w))))

val DisplayStyle = TextStyle(fontFamily = family(R.font.fraunces, 700), fontWeight = FontWeight(700), fontSize = 32.sp, lineHeight = 38.sp)
val HeadlineStyle = TextStyle(fontFamily = family(R.font.fraunces, 700), fontWeight = FontWeight(700), fontSize = 24.sp, lineHeight = 30.sp)
val TitleStyle = TextStyle(fontFamily = family(R.font.plus_jakarta_sans, 700), fontWeight = FontWeight(700), fontSize = 18.sp, lineHeight = 24.sp)
val BodyStyle = TextStyle(fontFamily = family(R.font.plus_jakarta_sans, 400), fontWeight = FontWeight(400), fontSize = 16.sp, lineHeight = 24.sp)
val LabelStyle = TextStyle(fontFamily = family(R.font.plus_jakarta_sans, 600), fontWeight = FontWeight(600), fontSize = 14.sp, lineHeight = 20.sp)
val CaptionStyle = TextStyle(fontFamily = family(R.font.plus_jakarta_sans, 400), fontWeight = FontWeight(400), fontSize = 12.sp, lineHeight = 16.sp)
val DataStyle = TextStyle(fontFamily = family(R.font.jetbrains_mono, 500), fontWeight = FontWeight(500), fontSize = 14.sp, lineHeight = 20.sp)
val AccentStyle = TextStyle(fontFamily = family(R.font.caveat, 600), fontWeight = FontWeight(600), fontSize = 20.sp, lineHeight = 24.sp)
val UrduStyle = TextStyle(fontFamily = family(R.font.noto_naskh_arabic, 400), fontWeight = FontWeight(400), fontSize = 18.sp, lineHeight = 32.sp)

val HumraahTypography = Typography(displaySmall = DisplayStyle, headlineSmall = HeadlineStyle, titleMedium = TitleStyle,
    bodyLarge = BodyStyle, labelLarge = LabelStyle, bodySmall = CaptionStyle)
