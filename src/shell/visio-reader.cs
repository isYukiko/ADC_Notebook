using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
public static class DrawingClipboard {
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr owner);
  [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
  [DllImport("gdi32.dll")] static extern uint GetEnhMetaFileBits(IntPtr handle,uint count,[Out] byte[] bytes);
  public static byte[] Read() {
    if(!OpenClipboard(IntPtr.Zero))return null;
    try {
      IntPtr handle=GetClipboardData(14);
      if(handle==IntPtr.Zero)return null;
      uint size=GetEnhMetaFileBits(handle,0,null);
      if(size<88||size>33554432)return null;
      byte[] bytes=new byte[size];
      return GetEnhMetaFileBits(handle,size,bytes)==size ? bytes : null;
    } finally {CloseClipboard();}
  }

  // Keep native EMF decoding outside Electron. Send only the original and PNG to the parent.
  [DllImport("user32.dll")] static extern bool EmptyClipboard();
  [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint format,IntPtr data);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern uint RegisterClipboardFormat(string format);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint ex,string cls,string name,uint style,int x,int y,int w,int h,IntPtr parent,IntPtr menu,IntPtr app,IntPtr param);
  [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr window);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint flags,UIntPtr size);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr data);
  [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr data);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalFree(IntPtr data);
  [DllImport("gdi32.dll")] static extern IntPtr SetEnhMetaFileBits(uint count,byte[] bytes);
  [DllImport("gdi32.dll")] static extern bool DeleteEnhMetaFile(IntPtr emf);

  static bool Publish(uint format,byte[] bytes,int skip){
    if(format==0)return false;
    int size=bytes.Length-skip;
    IntPtr mem=GlobalAlloc(2,(UIntPtr)size);
    if(mem==IntPtr.Zero)return false;
    try{
      IntPtr ptr=GlobalLock(mem);
      if(ptr==IntPtr.Zero)return false;
      try{Marshal.Copy(bytes,skip,ptr,size);}finally{GlobalUnlock(mem);}
      if(SetClipboardData(format,mem)==IntPtr.Zero)return false;
      mem=IntPtr.Zero; // The clipboard owns the allocation now.
      return true;
    }finally{if(mem!=IntPtr.Zero)GlobalFree(mem);}
  }
  static int Write(bool svg){
    var input=new BinaryReader(Console.OpenStandardInput());
    int len=input.ReadInt32(),pixels=input.ReadInt32();
    if(len<1||len>33554432||pixels<24||pixels>67108864)return 5;
    byte[] vector=input.ReadBytes(len),png=input.ReadBytes(pixels);
    if(png.Length!=pixels)return 5;
    // Office uses the vector format. Other applications can request PNG or CF_DIB.
    using(var source=new MemoryStream(png,false))
    using(var image=new Bitmap(source))
    using(var bmp=new MemoryStream()){
      using(var flat=new Bitmap(image.Width,image.Height,PixelFormat.Format24bppRgb)){
        using(var g=Graphics.FromImage(flat)){g.Clear(Color.White);g.DrawImageUnscaled(image,0,0);}
        flat.Save(bmp,ImageFormat.Bmp);
      }
      IntPtr win=CreateWindowEx(0,"STATIC","",0,0,0,0,0,new IntPtr(-3),IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
      if(win==IntPtr.Zero)return 6;
      IntPtr emf=IntPtr.Zero;
      try{
        if(!svg){emf=SetEnhMetaFileBits((uint)len,vector);if(emf==IntPtr.Zero)return 7;}
        for(int i=0;!OpenClipboard(win);i++){if(i>=8)return 8;System.Threading.Thread.Sleep(12);}
        try{
          if(!EmptyClipboard())return 9;
          if(svg){if(!Publish(RegisterClipboardFormat("image/svg+xml"),vector,0))return 10;}
          else {if(SetClipboardData(14,emf)==IntPtr.Zero)return 10;emf=IntPtr.Zero;}
          if(svg)Publish(RegisterClipboardFormat("PNG"),png,0); // Word prefers PNG over EMF. Keep CF_DIB for bitmap clients.
          return Publish(8,bmp.ToArray(),14)?0:11;
        }finally{CloseClipboard();}
      }finally{
        if(emf!=IntPtr.Zero)DeleteEnhMetaFile(emf);
        DestroyWindow(win);
      }
    }
  }
  public static int Main(string[] args) {
    try {
      if(args.Length==1&&args[0]=="sequence"){Console.Write(GetClipboardSequenceNumber());return 0;}
      if(args.Length==1)return Write(args[0]=="svg");
      byte[] emf=Read();
      if(emf==null)return 1;
      using(var stream=new MemoryStream(emf,false))
      using(var image=new Metafile(stream)) {
        int w=image.Width,h=image.Height;
        if(w<1||h<1||w>50000||h>50000)return 2;
        double scale=Math.Min(3.0,Math.Min(6144.0/Math.Max(w,h),Math.Sqrt(16000000.0/((double)w*h))));
        using(var bitmap=new Bitmap(Math.Max(1,(int)Math.Round(w*scale)),Math.Max(1,(int)Math.Round(h*scale))))
        using(var png=new MemoryStream()) {
          using(var g=Graphics.FromImage(bitmap)){
            g.SmoothingMode=SmoothingMode.HighQuality;
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode=PixelOffsetMode.HighQuality;
            g.CompositingQuality=CompositingQuality.HighQuality;
            g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            g.Clear(Color.White);
            g.DrawImage(image,0,0,bitmap.Width,bitmap.Height);
          }
          bitmap.Save(png,ImageFormat.Png);
          if(png.Length>33554432)return 3;
          using(var writer=new BinaryWriter(Console.OpenStandardOutput())){
            writer.Write(emf.Length);
            writer.Write(emf);
            writer.Write(png.GetBuffer(),0,(int)png.Length);
          }
        }
      }
      return 0;
    }catch(Exception){return 4;}
  }
}
