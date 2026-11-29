import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export function QuickAddWidget() {
  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#F5EFE6',
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: '#D6C6B2',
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
          backgroundColor: '#3E2723',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <TextWidget
          text="+"
          style={{
            fontSize: 28,
            fontWeight: '700',
            color: '#F5EFE6',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
