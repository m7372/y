package com.alameeere.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Alameeere TV: يعرض موقع مستودع y بواجهة مهيأة للتلفزيون والرسيفرات الضعيفة (أندرويد 5+ / بي اوت كيو أندرويد 6).
 * تنقل كامل بالريموت، مؤشر ماوس افتراضي، دعم الماوس الحقيقي، مشغل خفيف بالعتاد، مكتبة قرمزي، وتحديث من داخل التطبيق.
 */
public class MainActivity extends Activity {
    static final String HOST="m7372.github.io";
    static final String SITE="https://"+HOST+"/y/docs/";
    static final String VT="https://"+HOST+"/__tv/";
    static final String KRMZI=VT+"krmzi.html";
    private static final String UPDATE_API="https://api.github.com/repos/m7372/y/releases/latest";
    private static final String ACTION_INSTALL_STATUS="com.alameeere.tv.INSTALL_STATUS";
    private static final int REQ_PLAYER=77;

    private WebView web;private FrameLayout root;private CursorView cursor;private View customView;private WebChromeClient.CustomViewCallback customCb;
    private boolean cursorOn=false,okLong=false;private long lastBack=0;private boolean legacy;private String webUA="";
    private final Handler h=new Handler(Looper.getMainLooper());
    private final ExecutorService pool=Executors.newFixedThreadPool(4);

    private SharedPreferences prefs(){return getSharedPreferences("tv",MODE_PRIVATE);}
    private int dp(float n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}

    @SuppressLint({"SetJavaScriptEnabled","AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_FULLSCREEN);
        hideBars();
        root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(11,12,16));
        web=new WebView(this);web.setBackgroundColor(Color.rgb(11,12,16));
        web.setLayerType(View.LAYER_TYPE_HARDWARE,null);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        cursor=new CursorView(this);cursor.setVisibility(View.GONE);
        root.addView(cursor,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);

        WebSettings ws=web.getSettings();
        ws.setJavaScriptEnabled(true);ws.setDomStorageEnabled(true);ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        ws.setJavaScriptCanOpenWindowsAutomatically(false);ws.setSupportMultipleWindows(true);
        ws.setUseWideViewPort(true);ws.setLoadWithOverviewMode(true);
        ws.setSupportZoom(false);ws.setBuiltInZoomControls(false);ws.setDisplayZoomControls(false);
        ws.setTextZoom(100);
        webUA=ws.getUserAgentString();
        ws.setUserAgentString(webUA.replace("; wv",""));webUA=ws.getUserAgentString();
        legacy=decideLegacy();

        web.addJavascriptInterface(new TvBridge(),"TV");
        web.addJavascriptInterface(new KBridge(),"K");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setOnGenericMotionListener((v,e)->{ // ماوس حقيقي: نخفي المؤشر الافتراضي
            if(cursorOn&&(e.getSource()&InputDevice.SOURCE_MOUSE)==InputDevice.SOURCE_MOUSE)setCursor(false);
            return false;
        });
        web.setFocusable(true);web.setFocusableInTouchMode(true);web.requestFocus();

        web.loadUrl(SITE+"index.html");
        h.postDelayed(()->checkForUpdate(true),6000);
        if(!prefs().getBoolean("help_seen",false)){prefs().edit().putBoolean("help_seen",true).apply();h.postDelayed(this::showHelp,2500);}
        handleInstallIntent(getIntent());
    }

    @SuppressWarnings("deprecation")
    private void hideBars(){
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)hideBars();}

    // ======================= وضع التوافق للمتصفح القديم =======================
    static int chromeMajor(String ua){Matcher m=Pattern.compile("Chrome/(\\d+)").matcher(ua==null?"":ua);return m.find()?Integer.parseInt(m.group(1)):0;}
    private boolean decideLegacy(){
        String mode=prefs().getString("compat","auto");
        if("on".equals(mode))return true;if("off".equals(mode))return false;
        int v=chromeMajor(webUA);return v==0||v<80; // متصفح الرسيفرات القديمة لا يفهم جافاسكربت الحديث
    }

    /** عرض الصفحة: 1280 بكسل افتراضي يملأ شاشة التلفزيون (يتكيف مع 720p و1080p و4K) */
    private String viewportContent(){
        int z=prefs().getInt("zoom",0);
        boolean phone=getResources().getConfiguration().smallestScreenWidthDp<600;
        if(z==0&&phone)return "width=device-width,initial-scale=1";
        int w=Math.round(1280f*100f/(z==0?100:z));
        return "width="+w+",user-scalable=no";
    }

    private String injectHead(){
        StringBuilder sb=new StringBuilder();
        try{JSONObject cfg=new JSONObject();cfg.put("legacy",legacy);cfg.put("native",prefs().getBoolean("native",true));cfg.put("v",myVersionName());
            sb.append("<script>window.__TVCFG=").append(cfg).append(";</script>");}catch(Exception ignored){}
        if(legacy)sb.append("<script src=\"").append(VT).append("poly.js\"></script>");
        sb.append("<script src=\"").append(VT).append("tv.js\"></script>");
        return sb.toString();
    }
    private static final Pattern VIEWPORT=Pattern.compile("<meta[^>]+name=[\"']viewport[\"'][^>]*>",Pattern.CASE_INSENSITIVE);
    private static final Pattern HEAD=Pattern.compile("<head[^>]*>",Pattern.CASE_INSENSITIVE);
    String transformHtml(String html){
        String vp="<meta name=\"viewport\" content=\""+viewportContent()+"\">";
        Matcher m=VIEWPORT.matcher(html);
        html=m.find()?html.substring(0,m.start())+html.substring(m.end()):html;
        Matcher hm=HEAD.matcher(html);
        String add=vp+injectHead();
        if(hm.find())return html.substring(0,hm.end())+add+html.substring(hm.end());
        return add+html;
    }

    static String mimeOf(String path){
        String p=path.toLowerCase(Locale.US);
        if(p.endsWith(".js"))return "application/javascript";if(p.endsWith(".css"))return "text/css";
        if(p.endsWith(".json"))return "application/json";if(p.endsWith(".png"))return "image/png";if(p.endsWith(".svg"))return "image/svg+xml";
        return "text/html";
    }
    private byte[] readAsset(String name){try(InputStream in=getAssets().open(name)){return readAll(in);}catch(IOException e){return null;}}
    static byte[] readAll(InputStream in)throws IOException{ByteArrayOutputStream o=new ByteArrayOutputStream();byte[] b=new byte[16384];int n;while((n=in.read(b))!=-1)o.write(b,0,n);return o.toByteArray();}
    private WebResourceResponse resp(String mime,byte[] data){
        HashMap<String,String> hd=new HashMap<>();hd.put("Access-Control-Allow-Origin","*");hd.put("Cache-Control","no-cache");
        return new WebResourceResponse(mime,"utf-8",200,"OK",hd,new ByteArrayInputStream(data));
    }

    /** يقدّم ملفات التطبيق، ونسخة الموقع المتوافقة، ويحقن أدوات التلفزيون في صفحات الموقع */
    WebResourceResponse intercept(Uri u,String method){
        if(u==null||!"GET".equalsIgnoreCase(method)||!HOST.equals(u.getHost()))return null;
        String path=u.getPath()==null?"":u.getPath();
        try{
            if(path.startsWith("/__tv/")){
                String name="tv/"+path.substring(6);byte[] d=readAsset(name);if(d==null)return null;
                if(name.endsWith(".html"))d=transformHtml(new String(d,"UTF-8")).getBytes("UTF-8");
                return resp(mimeOf(name),d);
            }
            if(!path.startsWith("/y/docs/")||path.startsWith("/y/docs/data/"))return null;
            String rel=path.substring(8);if(rel.isEmpty())rel="index.html";
            boolean html=rel.endsWith(".html");
            if(legacy){
                byte[] d=readAsset("legacy/"+rel);
                if(d!=null){if(html)d=transformHtml(new String(d,"UTF-8")).getBytes("UTF-8");return resp(mimeOf(rel),d);}
            }
            if(!html)return null;
            HttpURLConnection c=(HttpURLConnection)new URL(u.toString()).openConnection();
            c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setRequestProperty("User-Agent",webUA);
            if(c.getResponseCode()!=200)return null;
            String s;try(InputStream in=c.getInputStream()){s=new String(readAll(in),"UTF-8");}
            return resp("text/html",transformHtml(s).getBytes("UTF-8"));
        }catch(Exception e){
            if(html(path)){byte[] d=readAsset("legacy/"+(path.length()>8?path.substring(8):"index.html"));
                if(d!=null)try{return resp("text/html",transformHtml(new String(d,"UTF-8")).getBytes("UTF-8"));}catch(Exception ignored){}}
            return null;
        }
    }
    private static boolean html(String p){return p.endsWith(".html")||p.endsWith("/");}

    private class Client extends WebViewClient{
        @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
            return intercept(r.getUrl(),r.getMethod());
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
            if(!r.isForMainFrame())return false;
            Uri u=r.getUrl();String s=u.toString();
            if(HOST.equals(u.getHost()))return false;
            if(s.startsWith("intent:")||s.startsWith("vlc:")||s.startsWith("market:")){
                try{Intent i=s.startsWith("intent:")?Intent.parseUri(s,Intent.URI_INTENT_SCHEME):new Intent(Intent.ACTION_VIEW,u);startActivity(i);}catch(Exception e){toast("التطبيق المطلوب غير مثبت");}
                return true;
            }
            return true; // روابط الإعلانات والصفحات الغريبة لا تفتح
        }
        @Override public void onReceivedSslError(WebView v,SslErrorHandler hd,SslError err){
            // أندرويد 6 لا يعرف شهادات Let's Encrypt الجديدة: نتحقق منها بالشهادات المضافة ثم نكمل
            String host=null;try{host=Uri.parse(err.getUrl()).getHost();}catch(Exception ignored){}
            final String fh=host;
            if(err.getPrimaryError()!=SslError.SSL_UNTRUSTED||fh==null){hd.cancel();return;}
            pool.execute(()->{boolean ok=TvApp.verifyHost(fh);runOnUiThread(()->{if(ok)hd.proceed();else hd.cancel();});});
        }
        @Override public void onPageFinished(WebView v,String url){web.requestFocus();}
    }

    private class Chrome extends WebChromeClient{
        @Override public boolean onCreateWindow(WebView v,boolean d,boolean g,android.os.Message m){return false;}
        @Override public void onShowCustomView(View view,CustomViewCallback cb){
            if(customView!=null){cb.onCustomViewHidden();return;}
            customView=view;customCb=cb;root.addView(view,1,new FrameLayout.LayoutParams(-1,-1));web.setVisibility(View.INVISIBLE);
        }
        @Override public void onHideCustomView(){
            if(customView==null)return;root.removeView(customView);customView=null;web.setVisibility(View.VISIBLE);
            if(customCb!=null)customCb.onCustomViewHidden();customCb=null;web.requestFocus();
        }
    }

    private void js(String code){if(web!=null)web.evaluateJavascript(code,null);}

    // ======================= جسر الصفحة =======================
    private class TvBridge{
        @JavascriptInterface public boolean play(String json){
            if(!prefs().getBoolean("native",true))return false;
            runOnUiThread(()->openPlayer(json));return true;
        }
        @JavascriptInterface public void toast(String s){runOnUiThread(()->MainActivity.this.toast(s));}
        @JavascriptInterface public void keyboard(){runOnUiThread(()->{web.requestFocus();InputMethodManager im=(InputMethodManager)getSystemService(Context.INPUT_METHOD_SERVICE);if(im!=null)im.showSoftInput(web,InputMethodManager.SHOW_FORCED);});}
        @JavascriptInterface public void krmzi(){runOnUiThread(()->web.loadUrl(KRMZI));}
        @JavascriptInterface public void cursor(boolean on){runOnUiThread(()->setCursor(on));}
        @JavascriptInterface public void menu(){runOnUiThread(MainActivity.this::showMenu);}
        @JavascriptInterface public String ua(){return webUA;}
    }
    private class KBridge{
        @JavascriptInterface public void get(String id,String url){
            pool.execute(()->{try{kcb(id,true,KrmziResolver.get(url,null));}catch(Exception e){kcb(id,false,String.valueOf(e.getMessage()));}});
        }
        @JavascriptInterface public void resolve(String id,String embed,String referer){
            pool.execute(()->{JSONObject r=KrmziResolver.resolve(embed,referer==null||referer.isEmpty()?null:referer);kcb(id,true,r.toString());});
        }
        @JavascriptInterface public void play(String json){
            try{JSONObject o=new JSONObject(json);o.put("live",false);o.put("fallback",false);final String j=o.toString();runOnUiThread(()->openPlayer(j));}catch(Exception ignored){}
        }
        @JavascriptInterface public void close(){runOnUiThread(()->{if(web.canGoBack())web.goBack();else web.loadUrl(SITE+"index.html");});}
    }
    private void kcb(String id,boolean ok,String data){js("window.__kcb&&window.__kcb("+JSONObject.quote(id)+","+ok+","+JSONObject.quote(data==null?"":data)+")");}

    private void openPlayer(String json){
        Intent i=new Intent(this,PlayerActivity.class);i.putExtra("data",json);
        try{startActivityForResult(i,REQ_PLAYER);}catch(Exception e){toast("تعذر فتح المشغل");}
    }
    @Override protected void onActivityResult(int req,int res,Intent data){
        super.onActivityResult(req,res,data);
        if(req!=REQ_PLAYER)return;
        if(res==PlayerActivity.RES_FALLBACK)js("window.TVJ&&TVJ.fallback()");
        else if(res==PlayerActivity.RES_NEXT)js("window.TVJ&&TVJ.zap(1)");
        else if(res==PlayerActivity.RES_PREV)js("window.TVJ&&TVJ.zap(-1)");
        else js("window.TVJ&&TVJ.afterNative()");
    }

    // ======================= الريموت والمؤشر =======================
    private void setCursor(boolean on){
        cursorOn=on;cursor.setVisibility(on?View.VISIBLE:View.GONE);
        if(on){if(cursor.x==0&&cursor.y==0)cursor.moveTo(root.getWidth()/2f,root.getHeight()/2f);toast("🖱 وضع المؤشر: الأسهم للتحريك، OK للنقر، رجوع للخروج");}
        js("window.TVJ&&TVJ.cursorMode("+on+")");
    }
    private void moveCursor(int dx,int dy,int repeat){
        float step=dp(9)*Math.min(1+repeat/2f,7);
        float nx=cursor.x+dx*step,ny=cursor.y+dy*step;
        int w=root.getWidth(),hh=root.getHeight();
        if(ny<dp(8)&&dy<0||ny>hh-dp(8)&&dy>0||nx<dp(8)&&dx<0||nx>w-dp(8)&&dx>0){
            js("window.TVJ&&TVJ.scrollAt("+(cursor.x/w)+","+(cursor.y/hh)+","+dx+","+dy+")");
        }
        cursor.moveTo(nx,ny);
        MotionEvent hv=MotionEvent.obtain(SystemClock.uptimeMillis(),SystemClock.uptimeMillis(),MotionEvent.ACTION_HOVER_MOVE,cursor.x,cursor.y,0);
        hv.setSource(InputDevice.SOURCE_MOUSE);web.dispatchGenericMotionEvent(hv);hv.recycle();
    }
    private void tapAt(float x,float y){
        long t=SystemClock.uptimeMillis();
        MotionEvent d=MotionEvent.obtain(t,t,MotionEvent.ACTION_DOWN,x,y,0);d.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        View target=customView!=null?customView:web;
        target.dispatchTouchEvent(d);d.recycle();
        h.postDelayed(()->{MotionEvent u=MotionEvent.obtain(t,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,x,y,0);u.setSource(InputDevice.SOURCE_TOUCHSCREEN);target.dispatchTouchEvent(u);u.recycle();},60);
    }

    @Override public boolean dispatchKeyEvent(KeyEvent e){
        int k=e.getKeyCode();boolean down=e.getAction()==KeyEvent.ACTION_DOWN;int rep=e.getRepeatCount();
        switch(k){
            case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER: case KeyEvent.KEYCODE_NUMPAD_ENTER: case KeyEvent.KEYCODE_BUTTON_A:
                if(down){if(rep==0)okLong=false;else if(rep>=2&&!okLong){okLong=true;setCursor(!cursorOn);}return true;}
                if(!okLong){if(cursorOn)tapAt(cursor.x,cursor.y);else js("window.TVJ&&TVJ.ok()");}
                okLong=false;return true;
            case KeyEvent.KEYCODE_DPAD_UP: case KeyEvent.KEYCODE_DPAD_DOWN: case KeyEvent.KEYCODE_DPAD_LEFT: case KeyEvent.KEYCODE_DPAD_RIGHT:
                if(cursorOn){if(down)moveCursor(k==KeyEvent.KEYCODE_DPAD_LEFT?-1:k==KeyEvent.KEYCODE_DPAD_RIGHT?1:0,k==KeyEvent.KEYCODE_DPAD_UP?-1:k==KeyEvent.KEYCODE_DPAD_DOWN?1:0,rep);return true;}
                break;
            case KeyEvent.KEYCODE_BACK: case KeyEvent.KEYCODE_ESCAPE: case KeyEvent.KEYCODE_BUTTON_B:
                if(down)return true;
                onBackKey();return true;
            case KeyEvent.KEYCODE_MENU: case KeyEvent.KEYCODE_SETTINGS: case KeyEvent.KEYCODE_PROG_BLUE:
                if(!down&&rep==0)showMenu();return true;
            case KeyEvent.KEYCODE_PROG_RED: if(!down)web.loadUrl(KRMZI);return true;
            case KeyEvent.KEYCODE_PROG_GREEN: if(!down)setCursor(!cursorOn);return true;
            case KeyEvent.KEYCODE_PROG_YELLOW: if(!down)web.loadUrl(SITE+"fulllive.html");return true;
            case KeyEvent.KEYCODE_CHANNEL_UP: case KeyEvent.KEYCODE_PAGE_UP: if(down&&rep==0)js("window.TVJ&&TVJ.zap(1,true)");return true;
            case KeyEvent.KEYCODE_CHANNEL_DOWN: case KeyEvent.KEYCODE_PAGE_DOWN: if(down&&rep==0)js("window.TVJ&&TVJ.zap(-1,true)");return true;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_MEDIA_PLAY: case KeyEvent.KEYCODE_MEDIA_PAUSE:
                if(!down)js("window.TVJ&&TVJ.playPause()");return true;
            case KeyEvent.KEYCODE_SEARCH: if(!down)js("window.TVJ&&TVJ.search()");return true;
            default: break;
        }
        return super.dispatchKeyEvent(e);
    }

    private void onBackKey(){
        if(cursorOn){setCursor(false);return;}
        if(customView!=null){new Chrome().onHideCustomView();if(customView!=null){root.removeView(customView);customView=null;web.setVisibility(View.VISIBLE);}return;}
        web.evaluateJavascript("window.TVJ?TVJ.back():false",v->{
            if("true".equals(v))return;
            if(web.canGoBack()){web.goBack();return;}
            long now=System.currentTimeMillis();
            if(now-lastBack<2200)finish();else{lastBack=now;toast("اضغط رجوع مرة ثانية للخروج");}
        });
    }

    // ======================= القائمة =======================
    private void showMenu(){
        int z=prefs().getInt("zoom",0);boolean nat=prefs().getBoolean("native",true);String compat=prefs().getString("compat","auto");
        String[] items={
            "📺 مكتبة قرمزي — المسلسلات التركية",
            "🏠 الصفحة الرئيسية",
            "📡 AlameeereFullLive (قنوات وأفلام ومسلسلات)",
            (cursorOn?"🖱 إيقاف مؤشر الماوس":"🖱 تشغيل مؤشر الماوس"),
            "🔍 حجم العرض: "+(z==0?"تلقائي":z+"%"),
            "▶ المشغل: "+(nat?"الخفيف (مستحسن للرسيفرات)":"مشغل الصفحة"),
            "⚙ وضع التوافق للأجهزة القديمة: "+("on".equals(compat)?"مفعّل":"off".equals(compat)?"متوقف":"تلقائي ("+(legacy?"مفعّل":"متوقف")+")"),
            "🔄 التحقق من التحديث",
            "↻ إعادة تحميل الصفحة",
            "❔ أزرار الريموت",
            "⏻ خروج"};
        new AlertDialog.Builder(this).setTitle("Alameeere TV  •  "+myVersionName()).setItems(items,(d,w)->{
            switch(w){
                case 0: web.loadUrl(KRMZI);break;
                case 1: web.loadUrl(SITE+"index.html");break;
                case 2: web.loadUrl(SITE+"fulllive.html");break;
                case 3: setCursor(!cursorOn);break;
                case 4: chooseZoom();break;
                case 5: prefs().edit().putBoolean("native",!nat).apply();toast(!nat?"المشغل الخفيف مفعّل":"مشغل الصفحة مفعّل");web.reload();break;
                case 6: chooseCompat();break;
                case 7: checkForUpdate(false);break;
                case 8: web.reload();break;
                case 9: showHelp();break;
                default: finish();
            }
        }).show();
    }
    private void chooseZoom(){
        final int[] vals={0,70,80,90,100,110,125,150};String[] l={"تلقائي (يناسب الشاشة)","70%","80%","90%","100%","110%","125%","150%"};
        new AlertDialog.Builder(this).setTitle("حجم العرض على الشاشة").setItems(l,(d,w)->{prefs().edit().putInt("zoom",vals[w]).apply();web.reload();}).show();
    }
    private void chooseCompat(){
        final String[] vals={"auto","on","off"};String[] l={"تلقائي (حسب متصفح الجهاز)","مفعّل دائمًا (للرسيفرات القديمة)","متوقف (الموقع المباشر)"};
        new AlertDialog.Builder(this).setTitle("وضع التوافق").setItems(l,(d,w)->{prefs().edit().putString("compat",vals[w]).apply();legacy=decideLegacy();web.clearCache(false);web.reload();}).show();
    }
    private void showHelp(){
        new AlertDialog.Builder(this).setTitle("أزرار الريموت").setMessage(
            "• الأسهم: التنقل بين الأقسام والقنوات\n"+
            "• OK: فتح / تشغيل\n"+
            "• ضغطة مطوّلة على OK: تشغيل/إيقاف مؤشر الماوس (للمشغلات داخل الصفحات)\n"+
            "• رجوع: إغلاق النافذة أو الرجوع للصفحة السابقة\n"+
            "• قائمة (Menu): الإعدادات، قرمزي، حجم العرض، التحديث\n"+
            "• القنوات +/− (أو أعلى/أسفل أثناء البث): القناة التالية/السابقة\n"+
            "• أحمر: قرمزي  •  أخضر: المؤشر  •  أصفر: FullLive  •  أزرق: القائمة\n"+
            "• يمين/يسار أثناء الحلقات: تقديم وتأخير 10 ثوانٍ\n"+
            "• الماوس والفأرة الهوائية تعمل مباشرة").setPositiveButton("تمام",null).show();
    }

    // ======================= التحديث من داخل التطبيق =======================
    @SuppressWarnings("deprecation")
    private long myVersionCode(){try{PackageInfo p=getPackageManager().getPackageInfo(getPackageName(),0);return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}catch(Exception e){return 0;}}
    private String myVersionName(){try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "?";}}
    private static String fmt(long b){return b<=0?"?":String.format(Locale.US,"%.1f MB",b/1048576f);}
    private void checkForUpdate(boolean silent){
        if(silent){long last=prefs().getLong("upd_last",0);if(System.currentTimeMillis()-last<3*3600_000L)return;}
        prefs().edit().putLong("upd_last",System.currentTimeMillis()).apply();
        if(!silent)toast("جارٍ التحقق من وجود تحديث…");
        pool.execute(()->{
            try{
                HttpURLConnection c=(HttpURLConnection)new URL(UPDATE_API).openConnection();c.setConnectTimeout(12000);c.setReadTimeout(15000);c.setRequestProperty("Accept","application/vnd.github+json");
                int code=c.getResponseCode();if(code==404)throw new Exception("لا يوجد إصدار منشور بعد");if(code!=200)throw new Exception("HTTP "+code);
                JSONObject j;try(InputStream in=c.getInputStream()){j=new JSONObject(new String(readAll(in),"UTF-8"));}
                long remote=0;try{remote=Long.parseLong(j.optString("tag_name","").replaceAll("[^0-9]",""));}catch(Exception ignored){}
                String apk=null;long size=0;JSONArray as=j.optJSONArray("assets");
                if(as!=null)for(int i=0;i<as.length();i++){JSONObject a=as.getJSONObject(i);if(a.optString("name").endsWith(".apk")){apk=a.optString("browser_download_url");size=a.optLong("size");break;}}
                final long r=remote;final String url=apk;final long sz=size;final String notes=j.optString("body","").trim();final String nm=j.optString("name","");
                runOnUiThread(()->{
                    if(isFinishing())return;
                    if(r>myVersionCode()&&url!=null){
                        new AlertDialog.Builder(this).setTitle("🔄 تحديث جديد متاح").setMessage("الإصدار الحالي: "+myVersionName()+"\nالإصدار الجديد: "+nm+"\nالحجم: "+fmt(sz)+(notes.isEmpty()?"":"\n\n"+notes))
                            .setNegativeButton("لاحقًا",null).setPositiveButton("تحديث الآن",(d,w)->downloadAndInstall(url,sz)).show();
                    }else if(!silent)new AlertDialog.Builder(this).setTitle("لا يوجد تحديث").setMessage("أنت تستخدم أحدث إصدار ("+myVersionName()+").").setPositiveButton("تمام",null).show();
                });
            }catch(Exception e){if(!silent)runOnUiThread(()->toast("تعذر التحقق من التحديث: "+e.getMessage()));}
        });
    }
    private void downloadAndInstall(String url,long size){
        if(Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){
            new AlertDialog.Builder(this).setTitle("إذن تثبيت التحديثات").setMessage("فعّل «السماح من هذا المصدر» لهذا التطبيق، ثم ارجع واضغط «تحديث الآن» مرة أخرى.")
                .setPositiveButton("فتح الإعداد",(d,w)->{try{startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName())));}catch(Exception e){toast("افتح الإعدادات يدويًا");}}).setNegativeButton("إلغاء",null).show();return;}
        ProgressBar pb=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);pb.setMax(100);pb.setPadding(dp(24),dp(20),dp(24),dp(20));
        AlertDialog dlg=new AlertDialog.Builder(this).setTitle("جارٍ تنزيل التحديث…").setView(pb).setCancelable(false).show();
        pool.execute(()->{
            PackageInstaller.Session session=null;
            try{
                HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setInstanceFollowRedirects(true);c.setConnectTimeout(15000);c.setReadTimeout(30000);
                int code=c.getResponseCode();if(code!=200)throw new Exception("HTTP "+code);
                long total=c.getContentLength();if(total<=0)total=size;
                PackageInstaller pi=getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp=new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(getPackageName());if(total>0)sp.setSize(total);
                int id=pi.createSession(sp);session=pi.openSession(id);
                try(InputStream in=c.getInputStream();OutputStream out=session.openWrite("update.apk",0,total>0?total:-1)){
                    byte[] b=new byte[65536];int n;long done=0;int lastP=-1;
                    while((n=in.read(b))>0){out.write(b,0,n);done+=n;if(total>0){int p=(int)(done*100/total);if(p!=lastP){lastP=p;runOnUiThread(()->pb.setProgress(p));}}}
                    session.fsync(out);
                }
                Intent i=new Intent(this,MainActivity.class).setAction(ACTION_INSTALL_STATUS).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                int flags=PendingIntent.FLAG_UPDATE_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0);
                PendingIntent pend=PendingIntent.getActivity(this,id,i,flags);
                session.commit(pend.getIntentSender());session.close();session=null;
                runOnUiThread(dlg::dismiss);
            }catch(Exception e){if(session!=null)try{session.abandon();}catch(Exception ignored){}runOnUiThread(()->{dlg.dismiss();toast("فشل التحديث: "+e.getMessage());});}
        });
    }
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);handleInstallIntent(intent);}
    @SuppressWarnings("deprecation")
    private void handleInstallIntent(Intent intent){
        if(intent==null||!ACTION_INSTALL_STATUS.equals(intent.getAction()))return;
        int st=intent.getIntExtra(PackageInstaller.EXTRA_STATUS,-999);
        if(st==PackageInstaller.STATUS_PENDING_USER_ACTION){Intent confirm=intent.getParcelableExtra(Intent.EXTRA_INTENT);if(confirm!=null){confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);try{startActivity(confirm);}catch(Exception e){toast("تعذر فتح شاشة التثبيت");}}}
        else if(st==PackageInstaller.STATUS_SUCCESS)toast("تم التحديث بنجاح ✅");
        else if(st!=-999){String m=intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            new AlertDialog.Builder(this).setTitle("لم يكتمل التحديث").setMessage((st==PackageInstaller.STATUS_FAILURE_CONFLICT||st==PackageInstaller.STATUS_FAILURE_INCOMPATIBLE?"توقيع النسخة المثبتة مختلف. احذف التطبيق مرة واحدة وثبّت آخر نسخة.\n\n":"")+(m==null?"":m)).setPositiveButton("تمام",null).show();}
    }

    @Override protected void onPause(){super.onPause();if(web!=null)web.onPause();}
    @Override protected void onResume(){super.onResume();hideBars();if(web!=null){web.onResume();js("window.kResume&&kResume()");}}
    @Override protected void onDestroy(){pool.shutdownNow();if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
