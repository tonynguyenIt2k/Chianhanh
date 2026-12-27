---
name: "ChiaNhanh Cobalt Mint"
description: "Hệ thống thiết kế Fintech tối giản, rõ ràng và đáng tin cậy cho ChiaNhanh — ứng dụng chia tiền nhóm và sổ nợ cá nhân chuẩn từng đồng."
---

## Overview

ChiaNhanh Cobalt Mint kết hợp sự tin cậy của một sổ cái tài chính hiện đại với cảm giác gần gũi, dễ dùng cho nhóm bạn trẻ và đồng nghiệp tại Việt Nam. Giao diện ưu tiên độ tương phản cao, số liệu rõ ràng trên từng dòng và hành động dùng thử ngay lập tức mà không cần đăng ký rườm rà.

Phong cách chủ đạo là **Tactile Paper Fintech**: nền sáng sạch sẽ (`#FAF8FF`), điểm nhấn Cobalt (`#0037B0` / `#1D4ED8`) cho hành động chính, sắc Mint (`#006C4A`) cho khoản được hoàn lại và sắc Đỏ (`#BA1A1A`) cho khoản cần trả thêm.

## Colors

Bảng màu sử dụng Cobalt làm màu chủ đạo để tạo cảm giác minh bạch và chính xác, kết hợp với Mint cho trạng thái hoàn tiền/dương và Error Red cho trạng thái cần trả/âm.

- **Primary (Cobalt):** Dùng cho nút CTA chính ("Bắt đầu miễn phí ngay"), liên kết nổi bật và trạng thái đang chọn.
- **Secondary (Mint):** Dùng cho số tiền được hoàn lại (`+560.000 đ`), trạng thái VietQR sẵn sàng và huy hiệu xác nhận.
- **Error (Crimson):** Dùng cho số tiền cần trả thêm (`-160.000 đ`) và cảnh báo sai lệch.
- **Surface & Container:** Phân tầng nhẹ nhàng từ `#FAF8FF` đến `#FFFFFF` giúp thẻ xem thử nổi bật tự nhiên.

```yaml
colors:
  accent: "#059669"
  light:
    primary: "#0037B0"
    on-primary: "#FFFFFF"
    primary-container: "#1D4ED8"
    on-primary-container: "#CAD3FF"
    secondary: "#006C4A"
    on-secondary: "#FFFFFF"
    secondary-container: "#82F5C1"
    on-secondary-container: "#00714E"
    tertiary: "#7F2500"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#A73400"
    on-tertiary-container: "#FFC9B7"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#1A1B23"
    surface: "#FAF8FF"
    surface-dim: "#D9D9E5"
    surface-bright: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F2FE"
    surface-container: "#EDEDF9"
    surface-container-high: "#E8E7F3"
    surface-container-highest: "#E2E1ED"
    on-surface: "#1A1B23"
    surface-variant: "#E0E1F4"
    on-surface-variant: "#434655"
    outline: "#747686"
    outline-variant: "#C4C5D7"
    inverse-surface: "#2E3039"
    inverse-on-surface: "#F0F0FB"
    inverse-primary: "#B7C4FF"
  dark:
    primary: "#B7C4FF"
    on-primary: "#002682"
    primary-container: "#1D4ED8"
    on-primary-container: "#CAD3FF"
    secondary: "#68DBA9"
    on-secondary: "#003825"
    secondary-container: "#25A475"
    on-secondary-container: "#002114"
    tertiary: "#FFB59C"
    on-tertiary: "#5C1900"
    tertiary-container: "#A73400"
    on-tertiary-container: "#FFC9B7"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#11131B"
    on-background: "#E2E1ED"
    surface: "#11131B"
    surface-dim: "#11131B"
    surface-bright: "#373942"
    surface-container-lowest: "#0C0E16"
    surface-container-low: "#1A1B23"
    surface-container: "#1E1F27"
    surface-container-high: "#282932"
    surface-container-highest: "#33343D"
    on-surface: "#E2E1ED"
    surface-variant: "#434655"
    on-surface-variant: "#C4C5D7"
    outline: "#8E90A0"
    outline-variant: "#434655"
    inverse-surface: "#E2E1ED"
    inverse-on-surface: "#2E3039"
    inverse-primary: "#2151DA"
```

## Typography

Hệ thống chữ kết hợp **Bricolage Grotesque** cho tiêu đề lớn giàu cá tính, **Plus Jakarta Sans** cho nội dung giao diện tiếng Việt mạch lạc, và **JetBrains Mono** cho mọi con số tiền tệ (`tabular-nums`) để các cột số luôn thẳng hàng.

```yaml
typography:
  display-lg:
    fontFamily: "Bricolage Grotesque"
    fontSize: 52px
    fontWeight: 700
    lineHeight: 58px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Bricolage Grotesque"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Bricolage Grotesque"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Bricolage Grotesque"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Bricolage Grotesque"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "JetBrains Mono"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.2px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Bố cục sử dụng **Fluid Grid** trên thiết bị di động (padding ngang `16px`) và **Fixed-Max-Width Grid** (`1200px`) trên máy tính với lưới 12 cột. Nhịp khoảng cách tuân thủ bước `4px` / `8px` để giữ sự gọn gàng của ứng dụng tài chính.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Sử dụng chiến lược **Tactile Paper**: các thẻ nội dung và bảng xem thử sử dụng nền trắng tinh (`surface-container-lowest`) kết hợp viền mảnh `1px` màu `outline-variant` và bóng đổ sắc nét nhẹ (`0 2px 0` hoặc `0 8px 24px -8px rgba(26,27,35,0.08)`), tránh bóng mờ nặng nề hay hiệu ứng kính mờ phức tạp.

## Shapes

Ngôn ngữ hình khối rõ ràng, chắc chắn: thẻ chính bo góc `12px`, nút bấm bo góc `8px` tạo cảm giác công cụ tài chính chuẩn xác, và thẻ trạng thái/chip dùng bo tròn hoàn toàn `9999px`.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Chuyển động nhanh, dứt khoát và không gây xao nhãng. Mọi phản hồi nút bấm hoặc chuyển tab diễn ra trong `120ms–200ms` theo đường cong `ease-out`, tôn trọng `prefers-reduced-motion` và chỉ tác động `transform`, `opacity`, `color`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Giọng điệu:** Thẳng thắn, thân thiện, thực tế kiểu Việt Nam (dùng ví dụ gần gũi như *Lẩu cuối tuần*, *Đà Lạt 3N2Đ*, *Trà sữa*, *50k*, *120k*).
- **Chữ hoa/thường:** Dùng Sentence case cho tiêu đề và nút bấm để dễ đọc nhanh.
- **Nhãn hành động:** Bắt đầu bằng động từ cụ thể (*Bắt đầu miễn phí ngay*, *Tạo mã VietQR*, *Xem thử link chia sẻ*).
- **Định dạng số:** Luôn dùng dấu chấm phân cách hàng nghìn kèm `đ` (`1.200.000 đ`, `+560.000 đ`, `-160.000 đ`) với `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
