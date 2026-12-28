package app.chianhanh.android.ui.screens

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.chianhanh.android.ui.components.BrandMark
import app.chianhanh.android.ui.components.PastelAmbientBackground
import app.chianhanh.android.ui.theme.ChiaColors

@Composable
fun LoginScreen(
    loading: Boolean,
    onGoogleSignIn: () -> Unit
) {
    PastelAmbientBackground {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                BrandMark(size = 84.dp)
                Spacer(Modifier.height(20.dp))
                Text(
                    text = "ChiaNhanh",
                    style = MaterialTheme.typography.headlineLarge,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Chia tiền nhóm thông minh & Sổ nợ cá nhân\n100% Native Android · Đồng bộ tức thì",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center
                )

                Spacer(Modifier.height(28.dp))

                val cardShape = RoundedCornerShape(26.dp)
                Surface(
                    shape = cardShape,
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(
                            elevation = 10.dp,
                            shape = cardShape,
                            ambientColor = ChiaColors.RosePrimary.copy(alpha = 0.14f),
                            spotColor = ChiaColors.RosePrimary.copy(alpha = 0.14f)
                        )
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.7f), cardShape)
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        FeatureRow(
                            icon = Icons.Rounded.Groups,
                            title = "Chia đều hoặc theo phần trăm",
                            desc = "Tự động tối ưu số lần chuyển khoản giữa mọi thành viên."
                        )
                        FeatureRow(
                            icon = Icons.Rounded.QrCode2,
                            title = "Tạo mã VietQR chuẩn ngân hàng",
                            desc = "Hiển thị QR tức thì ngay cả khi ngoại tuyến, kèm lời nhắc."
                        )
                        FeatureRow(
                            icon = Icons.Rounded.AccountBalanceWallet,
                            title = "Sổ nợ cá nhân & duyệt báo trả",
                            desc = "Đồng bộ thời gian thực với web chianhanh.vercel.app."
                        )
                    }
                }

                Spacer(Modifier.height(28.dp))

                Button(
                    onClick = onGoogleSignIn,
                    enabled = !loading,
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                ) {
                    if (loading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(22.dp),
                            strokeWidth = 2.5.dp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(Modifier.width(12.dp))
                        Text("Đang kết nối Google...")
                    } else {
                        Text(
                            text = "Đăng nhập bằng Google",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FeatureRow(icon: ImageVector, title: String, desc: String) {
    Row(verticalAlignment = Alignment.Top) {
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = ChiaColors.RosePrimary.copy(alpha = 0.12f),
            modifier = Modifier.size(42.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            }
        }
        Spacer(Modifier.width(12.dp))
        Column {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(
                desc,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
