import { night, nightAmount } from "@/nightPrices";
import { PricePanel } from "@/components/PricePanel";
import { StyleSheet, Text, View } from "react-native";
import { useCardScale } from "../cardScale";
import { money } from "../format";
import type { RetailPromotion } from "../retailPricePromotion";
import { FitText } from "./FitText";

export function RetailPriceComparison({ promotion, large=false, dark=false }:{
  promotion:RetailPromotion; large?:boolean; dark?:boolean;
}) {
  const scale=useCardScale();
  const k=large?1:scale;
  const {retail,card,price,retailSaving,cardSaving}=promotion;
  if(promotion.tariffs){
    const rows=[{label:"Акция розница",old:retail,value:promotion.tariffs.retail,saving:retailSaving},{label:"Акция по карте",old:card,value:promotion.tariffs.card,saving:cardSaving}];
    return <PricePanel dark={dark} style={{marginTop:large?14:9*k,borderRadius:14*k,paddingVertical:10*k,backgroundColor:dark?"transparent":"#fdf2f8",flexDirection:"row"}}>
      {rows.map((row,i)=><View key={row.label} accessible accessibilityLabel={`${row.label}: ${row.value===null?"цена не указана":money(row.value)}`}
        style={{flex:1,minWidth:0,alignItems:"center",paddingHorizontal:6*k,...(i?{borderLeftWidth:StyleSheet.hairlineWidth,borderLeftColor:dark?night.divider:"rgba(139,61,255,0.18)"}:{})}}>
        <Text style={{fontSize:large?12:10,fontWeight:"700",color:dark?night.label:"#b31668",textAlign:"center",minHeight:large?34:28}}>{row.label}</Text>
        {row.saving>0&&row.old!==null?<FitText style={{width:"100%",fontSize:large?18:12,textAlign:"center",color:dark?night.old:"#85808a",textDecorationLine:"line-through"}}>{money(row.old)}</FitText>:null}
        <FitText style={{width:"100%",fontSize:large?30:20,fontWeight:"800",textAlign:"center",color:dark?nightAmount(i):"#c71f75"}}>{row.value===null?"—":money(row.value)}</FitText>
        {row.saving>0?<FitText style={{width:"100%",fontSize:large?11:9,textAlign:"center",color:dark?night.saving:"#19793b",marginTop:4*k}}>Выгода {money(row.saving)}</FitText>:null}
      </View>)}
    </PricePanel>;
  }
  const old=[{label:"Розница",value:retail,saving:retailSaving},{label:"Скидка по карте",value:card,saving:cardSaving}];
  return <PricePanel dark={dark} style={{marginTop:large?14:9*k,borderRadius:14*k,paddingVertical:8*k,
    backgroundColor:dark?"transparent":"#fdf2f8"}}>
    <View style={{flexDirection:"row"}}>
      {old.map((row,i)=><View key={row.label} accessible
        accessibilityLabel={`${row.label}: ${row.value===null?"цена не указана":money(row.value)}`}
        style={{flex:1,minWidth:0,alignItems:"center",paddingHorizontal:6*k,
          ...(i>0?{borderLeftWidth:StyleSheet.hairlineWidth,borderLeftColor:dark?night.divider:"rgba(139,61,255,0.18)"}:{})}}>
        <Text numberOfLines={2} style={{fontSize:large?13:10,lineHeight:large?17:13,
          minHeight:large?34:26,textAlign:"center",color:dark?night.label:"#6B4E8A"}}>{row.label}</Text>
        <FitText style={{fontSize:large?20:13,fontWeight:"600",textAlign:"center",width:"100%",
          color:dark?night.old:row.saving>0?"#85808a":"#6B4E8A",textDecorationLine:row.saving>0?"line-through":"none"}}>
          {row.value===null?"—":money(row.value)}
        </FitText>
      </View>)}
    </View>
    <View accessible accessibilityLabel={`Акция розница: ${money(price)}`}
      style={{alignItems:"center",marginTop:8*k,paddingHorizontal:6*k,paddingTop:6*k,
        borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:dark?night.divider:"rgba(199,31,117,0.09)"}}>
      <Text style={{fontSize:large?12:10,fontWeight:"800",color:dark?night.label:"#b31668",backgroundColor:dark?night.gradient[0]:"#fce0ef",
        borderRadius:12*k,paddingHorizontal:9*k,paddingVertical:3*k}}>АКЦИЯ РОЗНИЦА</Text>
      <FitText style={{width:"100%",textAlign:"center",fontSize:large?34:scale===1?26:22,
        fontWeight:"800",color:dark?night.pink:"#c71f75",marginTop:3*k}}>{money(price)}</FitText>
      <View style={{alignSelf:"stretch",backgroundColor:dark?night.savingBg:"#e4f6e9",borderRadius:10*k,
        paddingHorizontal:5*k,paddingVertical:3*k,marginTop:4*k}}>
        <FitText minimumFontScale={0.7} style={{textAlign:"center",fontSize:large?12:10,fontWeight:"600",color:dark?night.saving:"#19793b"}}>
          {retailSaving>0?`Выгода ${money(retailSaving)} от розницы`:`Выгода ${money(cardSaving)} по карте`}
        </FitText>
      </View>
      {cardSaving>0&&card!==retail&&retailSaving>0?<Text numberOfLines={2}
        style={{fontSize:large?12:9,lineHeight:large?16:12,textAlign:"center",color:dark?night.label:"#78717c",marginTop:4*k}}>
        На {money(cardSaving)} дешевле цены по карте
      </Text>:null}
    </View>
  </PricePanel>;
}
