# GPX Flyover

อัปโหลดไฟล์ GPX, FIT หรือ zip (1 ไฟล์เส้นทาง = 1 วัน) แล้วสร้างวิดีโอ 3D แนวตั้ง 1080x1920
ทุกอย่างประมวลผลในเบราว์เซอร์ ไฟล์เส้นทางไม่ถูกอัปโหลดไป server
(เบราว์เซอร์จะโหลดภาพดาวเทียมของพื้นที่รอบเส้นทางจาก Esri และ AWS)

## รัน

    bun install
    bun run dev

เปิด http://localhost:3000 ด้วย Chrome

## หมายเหตุ

- ภาพดาวเทียม: Esri World Imagery ให้ตรวจเงื่อนไขการใช้งานก่อนเปิดให้คนอื่นใช้
- ความสูง: Mapzen terrarium tiles
- component ใน `src/components/ui` มาจาก shadcn/ui
