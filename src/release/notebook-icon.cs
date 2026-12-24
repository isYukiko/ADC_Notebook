using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

// Build-time only. Replace the primary Windows icon in the staged Electron copy.
class NotebookIcon {
    delegate bool NameCallback(IntPtr module, IntPtr type, IntPtr name, IntPtr arg);
    delegate bool LangCallback(IntPtr module, IntPtr type, IntPtr name, ushort lang, IntPtr arg);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern IntPtr LoadLibraryEx(string path, IntPtr file, int flags);
    [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern bool EnumResourceNames(IntPtr module, IntPtr type, NameCallback cb, IntPtr arg);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern bool EnumResourceLanguages(IntPtr module, IntPtr type, IntPtr name, LangCallback cb, IntPtr arg);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern IntPtr BeginUpdateResource(string path, bool clear);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern bool UpdateResource(IntPtr update, IntPtr type, IntPtr name, ushort lang, byte[] bytes, int size);
    [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern bool EndUpdateResource(IntPtr update, bool discard);
    static byte[] Resize(Image image, int size) {
        using(var bitmap=new Bitmap(size,size))
        using(var g=Graphics.FromImage(bitmap))
        using(var stream=new MemoryStream()) {
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode=PixelOffsetMode.HighQuality;
            g.DrawImage(image,new Rectangle(0,0,size,size));
            bitmap.Save(stream,ImageFormat.Png);
            return stream.ToArray();
        }
    }
    static void Main(string[] args) {
        string exe=Path.GetFullPath(args[0]);
        var zero=IntPtr.Zero;
        var groupType=(IntPtr)14;
        IntPtr group=zero;
        int language=-1;
        var module=LoadLibraryEx(exe,zero,2);
        if(module==zero) throw new IOException("Cannot load staged executable.");
        try {
            EnumResourceNames(module,groupType,(m,t,n,p)=>{group=n;return false;},zero);
            if(group==zero || group.ToInt64()>65535) throw new IOException("Expected a numeric Windows icon group.");
            EnumResourceLanguages(module,groupType,group,(m,t,n,l,p)=>{language=l;return false;},zero);
            if(language<0) throw new IOException("Missing icon language.");
        } finally { FreeLibrary(module); }
        var update=BeginUpdateResource(exe,false);
        if(update==zero) throw new IOException("Cannot update staged executable.");
        bool discard=true;
        try {
            using(var image=Image.FromFile(args[1]))
            using(var data=new MemoryStream())
            using(var writer=new BinaryWriter(data)) {
                int[] sizes={16,20,24,32,40,48,64,96,128,256};
                writer.Write((ushort)0); writer.Write((ushort)1); writer.Write((ushort)sizes.Length);
                foreach(int size in sizes) {
                    var png=Resize(image,size);
                    int id=1000+size;
                    if(!UpdateResource(update,(IntPtr)3,(IntPtr)id,(ushort)language,png,png.Length))
                        throw new IOException("Cannot embed icon "+size);
                    writer.Write((byte)(size%256)); writer.Write((byte)(size%256));
                    writer.Write((ushort)0); writer.Write((ushort)1); writer.Write((ushort)32);
                    writer.Write(png.Length); writer.Write((ushort)id);
                }
                var bytes=data.ToArray();
                if(!UpdateResource(update,groupType,group,(ushort)language,bytes,bytes.Length))
                    throw new IOException("Cannot update icon group.");
            }
            discard=false;
        } finally {
            if(!EndUpdateResource(update,discard)) throw new IOException("Cannot commit icon resources.");
        }
    }
}
