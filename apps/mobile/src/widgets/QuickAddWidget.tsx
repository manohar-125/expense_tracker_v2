import { FlexWidget, TextWidget } from 'react-native-android-widget';

export function QuickAddWidget() {
  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#F7F5F0',
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: '#DED9CE',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 6,
      }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'expensetracker://add' }}
      accessibilityLabel="Quick add expense, saving, or investment"
    >
      <FlexWidget
        style={{
          height: 44,
          width: 44,
          borderRadius: 14,
          backgroundColor: '#1B4332',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <TextWidget
          text="+"
          style={{
            fontSize: 28,
            fontWeight: '700',
            color: '#F7F5F0',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
