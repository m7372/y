package com.alameeere.tv;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.*;
import java.util.regex.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** يستخرج رابط البث المباشر (m3u8/mp4) من صفحات سيرفرات قرمزي ويقرأ الجودات الفعلية من ملف m3u8. */
final class KrmziResolver {
    static final String UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    private KrmziResolver(){}

    static String get(String url,String referer)throws IOException{
        String target=url;
        for(int hop=0;hop<6;hop++){
            HttpURLConnection c=(HttpURLConnection)new URL(target).openConnection();
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);
            c.setRequestProperty("User-Agent",UA);
            c.setRequestProperty("Accept-Language","ar,en;q=0.8");
            if(referer!=null)c.setRequestProperty("Referer",referer);
            int code=c.getResponseCode();
            if(code>=300&&code<400){String loc=c.getHeaderField("Location");c.disconnect();if(loc==null)throw new IOException("HTTP "+code);target=new URL(new URL(target),loc).toString();continue;}
            InputStream in=code>=400?c.getErrorStream():c.getInputStream();
            if(in==null){c.disconnect();throw new IOException("HTTP "+code);}
            ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[16384];int n;
            try(InputStream is=in){while((n=is.read(b))!=-1){out.write(b,0,n);if(out.size()>3_000_000)break;}}
            c.disconnect();
            if(code>=400)throw new IOException("HTTP "+code);
            return new String(out.toByteArray(),"UTF-8");
        }
        throw new IOException("تحويلات كثيرة");
    }

    static String origin(String url){try{URL u=new URL(url);return u.getProtocol()+"://"+u.getHost()+"/";}catch(Exception e){return null;}}

    /** فك ضغط eval(function(p,a,c,k,e,d)...) المستخدم في مشغلات JWPlayer. */
    static String unpack(String src){
        Matcher m=Pattern.compile("\\}\\('(.*?)',(\\d+),(\\d+),'(.*?)'\\.split\\('\\|'\\)",Pattern.DOTALL).matcher(src);
        StringBuilder all=new StringBuilder();
        while(m.find()){
            String p=m.group(1).replace("\\'","'");int a=Integer.parseInt(m.group(2));String[] k=m.group(4).split("\\|",-1);
            Matcher w=Pattern.compile("\\b\\w+\\b").matcher(p);StringBuffer sb=new StringBuffer();
            while(w.find()){
                String tok=w.group();long v=decode(tok,a);String rep=tok;
                if(v>=0&&v<k.length&&!k[(int)v].isEmpty())rep=k[(int)v];
                w.appendReplacement(sb,Matcher.quoteReplacement(rep));
            }
            w.appendTail(sb);all.append(sb).append('\n');
        }
        return all.toString();
    }
    private static final String DIG="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static long decode(String s,int base){
        long v=0;
        for(int i=0;i<s.length();i++){char ch=s.charAt(i);int d=DIG.indexOf(ch);if(d<0||d>=base)return -1;v=v*base+d;if(v>Integer.MAX_VALUE)return -1;}
        return v;
    }

    private static final Pattern STREAM=Pattern.compile("https?:[^\"'\\s<>]+?\\.(?:m3u8|mp4)(?:\\?[^\"'\\s<>]*)?");
    private static String findStream(String s){
        s=s.replace("\\/","/");
        Matcher m=STREAM.matcher(s);String mp4=null;
        while(m.find()){String u=m.group();if(u.contains(".m3u8"))return u;if(mp4==null&&!u.contains("/srt/"))mp4=u;}
        return mp4;
    }

    /** النتيجة: {ok, url, referer, type, qualities[{w,h,bw}], multi[]} */
    static JSONObject resolve(String embed,String parentReferer){
        JSONObject r=new JSONObject();
        try{
            if(embed.startsWith("//"))embed="https:"+embed;
            embed=embed.replace(" ","");
            String host=new URL(embed).getHost().toLowerCase(Locale.ROOT);
            r.put("embed",embed);
            String direct=null,ref=origin(embed);
            if(embed.matches("(?i).*\\.(m3u8|mp4)(\\?.*)?$")){direct=embed;ref=parentReferer;}
            else if(host.contains("anaplayer")){
                String page=get(embed,parentReferer);
                JSONArray multi=new JSONArray();LinkedHashSet<String> seen=new LinkedHashSet<>();
                Matcher sv=Pattern.compile("href=\"([^\"]*[?&]serv=\\d+)\"").matcher(page);
                ArrayList<String> servs=new ArrayList<>();while(sv.find())if(seen.add(sv.group(1)))servs.add(sv.group(1).replace("&amp;","&"));
                if(servs.isEmpty())servs.add(embed);
                for(String s:servs){
                    try{String pg=s.equals(embed)?page:get(s,parentReferer);Matcher f=Pattern.compile("<iframe[^>]+src=\"([^\"]+)\"").matcher(pg);if(f.find()){String u=f.group(1);if(u.startsWith("//"))u="https:"+u;multi.put(u);}}catch(Exception ignored){}
                }
                r.put("ok",multi.length()>0);r.put("multi",multi);r.put("referer",origin(embed));
                return r;
            }
            else if(host.contains("ok.ru")){
                String page=get(embed,parentReferer);
                Matcher o=Pattern.compile("data-options=\"([^\"]+)\"").matcher(page);
                if(o.find()){
                    String js=o.group(1).replace("&quot;","\"").replace("&amp;","&");
                    JSONObject opt=new JSONObject(js);String md=opt.optJSONObject("flashvars")!=null?opt.optJSONObject("flashvars").optString("metadata",""):"";
                    if(!md.isEmpty()){JSONObject meta=new JSONObject(md);direct=meta.optString("hlsManifestUrl",null);
                        if(direct==null||direct.isEmpty()){JSONArray v=meta.optJSONArray("videos");if(v!=null&&v.length()>0)direct=v.getJSONObject(v.length()-1).optString("url",null);}}
                }
                ref="https://ok.ru/";
            }
            else if(host.contains("dailymotion.com")||host.contains("cloud.mail.ru")){
                direct=null;
            }
            else{
                String page=get(embed,parentReferer);
                direct=findStream(page);
                if(direct==null&&page.contains("eval(function(p,a,c,k,e"))direct=findStream(unpack(page));
                if(direct==null){Matcher f=Pattern.compile("<iframe[^>]+src=\"(https?:)?//([^\"]+)\"").matcher(page);if(f.find()){JSONObject in=resolve("https://"+f.group(2),embed);if(in.optBoolean("ok"))return in;}}
            }
            if(direct==null||direct.isEmpty()){r.put("ok",false);r.put("reason","web");return r;}
            r.put("ok",true);r.put("url",direct);r.put("referer",ref);
            boolean hls=direct.contains(".m3u8");r.put("type",hls?"hls":"mp4");
            JSONArray q=new JSONArray();
            if(hls){
                try{
                    String m3u=get(direct,ref);
                    Matcher sm=Pattern.compile("#EXT-X-STREAM-INF:([^\\n]*)").matcher(m3u);
                    while(sm.find()){
                        String a=sm.group(1);JSONObject one=new JSONObject();
                        Matcher res=Pattern.compile("RESOLUTION=(\\d+)x(\\d+)").matcher(a);if(res.find()){one.put("w",Integer.parseInt(res.group(1)));one.put("h",Integer.parseInt(res.group(2)));}
                        Matcher bw=Pattern.compile("(?<![-A-Z])BANDWIDTH=(\\d+)").matcher(a);if(bw.find())one.put("bw",Long.parseLong(bw.group(1)));
                        if(one.has("h"))q.put(one);
                    }
                    if(!m3u.contains("#EXTM3U")){r.put("ok",false);r.put("reason","dead");return r;}
                }catch(Exception e){r.put("ok",false);r.put("reason","dead");return r;}
            }
            r.put("qualities",q);
        }catch(Exception e){try{r.put("ok",false);r.put("reason","error");r.put("error",String.valueOf(e.getMessage()));}catch(Exception ignored){}}
        return r;
    }
}
