# AZaloHub

AZaloHub là ứng dụng Windows hỗ trợ đăng nhập Zalo bằng mã QR, đồng bộ bạn bè, nhóm và nhãn, quản lý chiến dịch gửi tin và nhập/xuất dữ liệu. Ứng dụng sử dụng thư viện Zalo không chính thức `zca-js`; việc sử dụng có thể chịu các giới hạn từ Zalo.

## Phát triển và tạo bộ cài

Yêu cầu Node.js 24 và npm trên Windows:

```powershell
npm ci
npm run typecheck
npm run dev
```

Dùng `npm run dist` để tạo bộ cài Windows x64 trong `dist/`. Quy trình GitHub Actions tạo bản build để kiểm tra; các bản build này chưa được ký số.

## Code signing policy

AZaloHub dự định đăng ký chương trình ký miễn phí của SignPath Foundation. Dự án chưa được xác nhận tham gia và các bản build hiện tại chưa được ký bởi SignPath. Xem [chính sách ký dự kiến](CODE_SIGNING.md).

## Dữ liệu

Ứng dụng kết nối với dịch vụ Zalo khi đăng nhập và sử dụng các chức năng Zalo. Thông tin phiên được mã hóa bằng cơ chế lưu trữ an toàn của hệ điều hành; dữ liệu đồng bộ, chiến dịch và nhật ký được lưu trên máy. Người dùng có thể xuất dữ liệu và chọn tệp đính kèm khi sử dụng ứng dụng.

## Giấy phép

Mã nguồn AZaloHub được phát hành theo [giấy phép MIT](LICENSE). Các thành phần bên thứ ba có giấy phép riêng.
